'use client';
import * as React from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, CheckCircle2, Calendar, SlidersHorizontal, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '@/lib/db/dexie';
import { enqueueOp } from '@/lib/sync/engine';
import { useClientSession } from '@/lib/auth/use-session';
import { formatHM } from '@/lib/time';
import { AppHeader } from '@/components/app/AppHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SegmentedControl } from '@/components/forms/SegmentedControl';
import { SelectField } from '@/components/forms/SelectField';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerFooter,
} from '@/components/ui/drawer';
import type { PayItem } from '@/lib/types';

export default function PayrollPage() {
  const { session } = useClientSession();
  const payRuns = useLiveQuery(() => db.pay_runs.toArray(), []) ?? [];
  const payItems = useLiveQuery(() => db.pay_items.toArray(), []) ?? [];
  const profiles = useLiveQuery(() => db.profiles.toArray(), []) ?? [];
  const attendance = useLiveQuery(() => db.attendance.toArray(), []) ?? [];
  const payRates = useLiveQuery(() => db.pay_rates.toArray(), []) ?? [];
  const workplaces = useLiveQuery(() => db.workplaces.toArray(), []) ?? [];
  const groups = useLiveQuery(() => db.groups.toArray(), []) ?? [];
  const wpLinks = useLiveQuery(() => db.workplace_members.toArray(), []) ?? [];

  const [scope, setScope] = React.useState<'all' | 'team' | 'group' | 'workplace'>('all');
  const [scopeId, setScopeId] = React.useState('');
  const [selectedItem, setSelectedItem] = React.useState<PayItem | null>(null);
  const [adjAmount, setAdjAmount] = React.useState('0');
  const [adjReason, setAdjReason] = React.useState('');

  if (!session || session.role !== 'supervisor') {
    return (
      <div>
        <AppHeader title="Payroll" backHref="/more" />
        <div className="p-6 text-center space-y-2">
          <Lock className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="text-sm font-bold">Supervisor access only</p>
        </div>
      </div>
    );
  }

  const allMembers = profiles.filter((p) => p.role === 'team_member');

  const targetMembers = React.useMemo(() => {
    if (scope === 'team' && scopeId) {
      return allMembers.filter((m) => m.id === scopeId);
    }
    if (scope === 'group' && scopeId) {
      const grp = groups.find((g) => g.id === scopeId);
      const ids = new Set(grp?.member_ids ?? []);
      return allMembers.filter((m) => ids.has(m.id));
    }
    if (scope === 'workplace' && scopeId) {
      const ids = new Set(wpLinks.filter((l) => l.workplace_id === scopeId).map((l) => l.user_id));
      return allMembers.filter((m) => ids.has(m.id));
    }
    return allMembers;
  }, [scope, scopeId, allMembers, groups, wpLinks]);

  const targetIds = new Set(targetMembers.map((m) => m.id));
  const activeRun = payRuns[0];
  const runItems = (
    activeRun ? payItems.filter((i) => i.pay_run_id === activeRun.id) : payItems
  ).filter((i) => scope === 'all' || targetIds.has(i.user_id));

  const totalNet = runItems.reduce((acc, i) => acc + i.net, 0);

  const handleCreateRun = async () => {
    const members = targetMembers;
    const payload = {
      periodStart: '2026-12-01',
      periodEnd: '2026-12-31',
      includeFlagged: false,
      members: members.map((m) => ({
        userId: m.id,
        segments: attendance
          .filter(
            (a) =>
              a.user_id === m.id &&
              a.worked_minutes !== null &&
              (scope !== 'workplace' || !scopeId || a.workplace_id === scopeId),
          )
          .map((a) => ({
            date: a.check_in_at.slice(0, 10),
            workplaceId: a.workplace_id,
            workplaceName: workplaces.find((w) => w.id === a.workplace_id)?.name,
            workedMin: a.worked_minutes ?? 0,
            lateMin: a.late_minutes,
            status: a.status,
          })),
        rates: payRates
          .filter((r) => r.user_id === m.id)
          .map((r) => ({
            workplaceId: r.workplace_id,
            hourly: r.hourly_rate,
            from: r.effective_from,
            to: r.effective_to,
          })),
      })),
    };

    const res = await fetch('/api/payroll/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      toast.error('Failed to calculate pay run');
      return;
    }
    const data = await res.json();
    await db.pay_runs.put({
      id: data.payRunId,
      org_id: session.orgId,
      period_start: data.periodStart,
      period_end: data.periodEnd,
      status: 'draft',
      created_at: new Date().toISOString(),
    });
    for (const item of data.items) {
      await db.pay_items.put({
        ...item,
        pay_run_id: data.payRunId,
        org_id: session.orgId,
        pay_date: null,
        paid_at: null,
        payment_method: null,
        payment_ref: null,
      });
    }
    toast.success('New pay run calculated');
  };

  const applyAdjustment = async () => {
    if (!selectedItem) return;
    const adj = parseFloat(adjAmount) || 0;
    const net = Math.round((selectedItem.gross - selectedItem.late_deduction + adj) * 100) / 100;
    const patch = {
      adjustment: adj,
      adjustment_reason: adjReason || 'Supervisor adjustment',
      net,
    };
    await db.pay_items.update(selectedItem.id, patch);
    void enqueueOp('pay_item.upsert', { ...selectedItem, ...patch });
    setSelectedItem(null);
    toast.success('Pay item adjusted');
  };

  const markStatus = async (item: PayItem, status: 'scheduled' | 'paid') => {
    const patch = {
      status,
      pay_date: status === 'scheduled' ? '2026-12-31' : item.pay_date,
      paid_at: status === 'paid' ? new Date().toISOString() : null,
      payment_method: 'Bank transfer',
    };
    await db.pay_items.update(item.id, patch);
    void enqueueOp('pay_item.upsert', { ...item, ...patch });
    toast.success(`Marked as ${status}`);
  };

  return (
    <div>
      <AppHeader
        title="Payroll"
        subtitle={activeRun ? `${activeRun.period_start} → ${activeRun.period_end}` : 'No pay runs'}
        backHref="/more"
        rightSlot={
          <Button size="sm" onClick={handleCreateRun}>
            <Plus className="h-4 w-4" />
            New Run
          </Button>
        }
      />

      <div className="space-y-4 p-4">
        <SegmentedControl
          value={scope}
          onChange={(v) => {
            setScope(v as 'all' | 'team' | 'group' | 'workplace');
            if (v === 'team' && allMembers[0]) setScopeId(allMembers[0].id);
            else if (v === 'group' && groups[0]) setScopeId(groups[0].id);
            else if (v === 'workplace' && workplaces[0]) setScopeId(workplaces[0].id);
            else setScopeId('');
          }}
          options={[
            { value: 'all', label: 'All' },
            { value: 'team', label: 'Team' },
            { value: 'group', label: 'Group' },
            { value: 'workplace', label: 'Workplace' },
          ]}
        />

        {scope === 'team' && allMembers.length > 0 ? (
          <SelectField
            value={scopeId}
            onChange={setScopeId}
            searchable
            title="Select Team Member"
            options={allMembers.map((m) => ({
              value: m.id,
              label: m.full_name,
              sublabel: m.phone_e164,
              avatarText: m.full_name.split(' ').map((n) => n[0]).join('').slice(0, 2),
            }))}
          />
        ) : null}

        {scope === 'group' && groups.length > 0 ? (
          <SelectField
            value={scopeId}
            onChange={setScopeId}
            title="Select Group"
            options={groups.map((g) => ({
              value: g.id,
              label: g.name,
              sublabel: `${g.member_ids?.length ?? 0} members`,
            }))}
          />
        ) : null}

        {scope === 'workplace' && workplaces.length > 0 ? (
          <SelectField
            value={scopeId}
            onChange={setScopeId}
            title="Select Workplace"
            options={workplaces.map((w) => ({
              value: w.id,
              label: w.name,
              sublabel: w.address ?? undefined,
            }))}
          />
        ) : null}

        <Card className="bg-primary text-primary-foreground border-0">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-white/75">
                Total Net Payroll
              </p>
              <p className="text-3xl font-bold tabular-nums">£{totalNet.toFixed(2)}</p>
            </div>
            <Badge variant="secondary">{runItems.length} members</Badge>
          </CardContent>
        </Card>

        <div className="space-y-2.5">
          {runItems.map((item) => {
            const member = profiles.find((p) => p.id === item.user_id);
            return (
              <Card key={item.id}>
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-base font-bold">{member?.full_name ?? 'Member'}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {formatHM(item.minutes_worked)} worked · Gross £{item.gross.toFixed(2)}
                        {item.adjustment !== 0 ? ` · Adj £${item.adjustment.toFixed(2)}` : ''}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-bold text-primary tabular-nums">
                        £{item.net.toFixed(2)}
                      </p>
                      <Badge
                        variant={
                          item.status === 'paid'
                            ? 'success'
                            : item.status === 'scheduled'
                              ? 'soft'
                              : 'warning'
                        }
                      >
                        {item.status}
                      </Badge>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setSelectedItem(item);
                        setAdjAmount(String(item.adjustment));
                        setAdjReason(item.adjustment_reason ?? '');
                      }}
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      Adjust
                    </Button>
                    {item.status === 'unpaid' ? (
                      <Button
                        size="sm"
                        variant="soft"
                        onClick={() => void markStatus(item, 'scheduled')}
                      >
                        <Calendar className="h-3.5 w-3.5" />
                        Schedule
                      </Button>
                    ) : null}
                    {item.status !== 'paid' ? (
                      <Button
                        size="sm"
                        className="ml-auto bg-emerald-600 hover:bg-emerald-700"
                        onClick={() => void markStatus(item, 'paid')}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Mark Paid
                      </Button>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      <Drawer open={Boolean(selectedItem)} onOpenChange={(o) => !o && setSelectedItem(null)}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Adjust Pay Line</DrawerTitle>
          </DrawerHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Adjustment Amount (£, + or -)</Label>
              <Input
                type="number"
                step="0.5"
                value={adjAmount}
                onChange={(e) => setAdjAmount(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Reason (required for audit log)</Label>
              <Input
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value)}
                placeholder="e.g. Travel expense or bonus"
              />
            </div>
          </div>

          <DrawerFooter>
            <Button size="lg" className="w-full" onClick={applyAdjustment}>
              Save Adjustment
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
