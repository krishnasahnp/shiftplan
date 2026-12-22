'use client';
import * as React from 'react';
import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Users,
  PoundSterling,
  Plus,
  CheckCircle2,
  Lock,
  ChevronRight,
  Bell,
} from 'lucide-react';
import { toast } from 'sonner';
import { db } from '@/lib/db/dexie';
import { enqueueOp } from '@/lib/sync/engine';
import { useClientSession } from '@/lib/auth/use-session';
import { formatHM } from '@/lib/time';
import { AppHeader } from '@/components/app/AppHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ReportExportPanel } from '@/components/features/reports/ReportExportPanel';

function GroupDetailInner() {
  const params = useSearchParams();
  const id = params.get('id') || '';
  const { session } = useClientSession();
  const isSupervisor = session?.role === 'supervisor';

  const group = useLiveQuery(() => db.groups.get(id), [id]);
  const profiles = useLiveQuery(() => db.profiles.toArray(), []) ?? [];
  const attendance = useLiveQuery(() => db.attendance.toArray(), []) ?? [];
  const payRates = useLiveQuery(() => db.pay_rates.toArray(), []) ?? [];
  const payItems = useLiveQuery(() => db.pay_items.toArray(), []) ?? [];
  const workplaces = useLiveQuery(() => db.workplaces.toArray(), []) ?? [];

  if (!group) {
    return (
      <div>
        <AppHeader title="Group" backHref="/teams" />
        <p className="p-6 text-sm text-muted-foreground">Group not found.</p>
      </div>
    );
  }

  const memberIds = new Set(group.member_ids ?? []);
  const groupMembers = profiles.filter((p) => memberIds.has(p.id));
  const groupPayItems = payItems.filter((i) => memberIds.has(i.user_id));
  const totalNet = groupPayItems.reduce((s, i) => s + i.net, 0);

  const handleRunGroupPayroll = async () => {
    if (!session || groupMembers.length === 0) return;
    const res = await fetch('/api/payroll/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        periodStart: '2026-12-01',
        periodEnd: '2026-12-31',
        includeFlagged: false,
        members: groupMembers.map((m) => ({
          userId: m.id,
          segments: attendance
            .filter((a) => a.user_id === m.id && a.worked_minutes !== null)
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
      }),
    });

    if (!res.ok) {
      toast.error('Failed to calculate group payroll');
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
    toast.success(`Calculated payroll for ${group.name}`);
  };

  const handleSettleGroup = async () => {
    const nowIso = new Date().toISOString();
    for (const item of groupPayItems.filter((i) => i.status !== 'paid')) {
      const patch = {
        status: 'paid' as const,
        paid_at: nowIso,
        payment_method: 'Bank transfer',
        payment_ref: `GRP-${nowIso.slice(0, 10)}`,
      };
      await db.pay_items.update(item.id, patch);
      void enqueueOp('pay_item.upsert', { ...item, ...patch });
    }
    toast.success(`Settled all group payments for ${group.name}`);
  };

  return (
    <div className="space-y-3 pb-4">
      <AppHeader
        title={group.name}
        subtitle={`${groupMembers.length} team members`}
        backHref="/teams"
      />

      <div className="space-y-3 px-3.5">
        <Card className="rounded-2xl">
          <CardContent className="p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div
                className="flex h-12 w-12 items-center justify-center rounded-2xl text-white"
                style={{ backgroundColor: group.color || '#004aad' }}
              >
                <Users className="h-6 w-6" />
              </div>
              <div>
                <p className="text-base font-bold">{group.name}</p>
                <p className="text-xs text-muted-foreground">{groupMembers.length} members</p>
              </div>
            </div>
            <Button
              size="sm"
              variant="soft"
              onClick={() => toast.success(`Alert sent to ${group.name}`)}
            >
              <Bell className="h-4 w-4" />
              Notify Group
            </Button>
          </CardContent>
        </Card>

        <Tabs defaultValue="members">
          <TabsList className="w-full">
            <TabsTrigger value="members" className="flex-1">
              Members ({groupMembers.length})
            </TabsTrigger>
            <TabsTrigger value="reports" className="flex-1">
              Reports
            </TabsTrigger>
            {isSupervisor ? (
              <TabsTrigger value="payroll" className="flex-1">
                Payroll ({groupPayItems.length})
              </TabsTrigger>
            ) : null}
          </TabsList>

          <TabsContent value="members" className="space-y-2">
            {groupMembers.map((m) => (
              <Link key={m.id} href={`/teams/view?id=${m.id}`} className="block">
                <Card className="rounded-2xl">
                  <CardContent className="flex items-center justify-between p-3.5">
                    <div className="flex items-center gap-3">
                      <Avatar className="h-10 w-10">
                        <AvatarFallback>
                          {m.full_name.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="text-sm font-bold">{m.full_name}</p>
                        <p className="text-xs text-muted-foreground tabular-nums">{m.phone_e164}</p>
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  </CardContent>
                </Card>
              </Link>
            ))}
          </TabsContent>

          <TabsContent value="reports" className="space-y-3">
            <ReportExportPanel
              scope="group"
              scopeRefId={group.id}
              scopeName={group.name}
              memberIdsFilter={groupMembers.map((m) => m.id)}
            />
          </TabsContent>

          {isSupervisor ? (
            <TabsContent value="payroll" className="space-y-3">
              <div className="flex items-center gap-2 rounded-2xl bg-primary-soft px-3.5 py-2 text-xs font-bold text-primary">
                <Lock className="h-3.5 w-3.5" />
                <span>Group-Wise Payroll (Supervisor Only)</span>
              </div>

              <Card className="rounded-2xl bg-primary text-primary-foreground border-0">
                <CardContent className="p-4 flex items-center justify-between">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-white/75">
                      Group Net Payroll
                    </p>
                    <p className="text-2xl font-bold tabular-nums">£{totalNet.toFixed(2)}</p>
                  </div>
                  <PoundSterling className="h-7 w-7 text-white/75" />
                </CardContent>
              </Card>

              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" onClick={() => void handleRunGroupPayroll()}>
                  <Plus className="h-4 w-4" />
                  Run Group Pay
                </Button>
                <Button
                  className="bg-emerald-600 hover:bg-emerald-700"
                  onClick={() => void handleSettleGroup()}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Settle Group
                </Button>
              </div>

              <div className="space-y-2">
                {groupPayItems.map((item) => {
                  const member = profiles.find((p) => p.id === item.user_id);
                  return (
                    <Link key={item.id} href={`/teams/view?id=${item.user_id}`} className="block">
                      <Card className="rounded-2xl">
                        <CardContent className="flex items-center justify-between p-3.5">
                          <div>
                            <p className="text-sm font-bold">{member?.full_name ?? 'Member'}</p>
                            <p className="text-xs text-muted-foreground tabular-nums">
                              {formatHM(item.minutes_worked)} worked · Gross £{item.gross.toFixed(2)}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-sm font-bold text-primary tabular-nums">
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
                              className="text-[10px]"
                            >
                              {item.status}
                            </Badge>
                          </div>
                        </CardContent>
                      </Card>
                    </Link>
                  );
                })}
              </div>
            </TabsContent>
          ) : null}
        </Tabs>
      </div>
    </div>
  );
}

export default function GroupDetailPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading...</div>}>
      <GroupDetailInner />
    </Suspense>
  );
}
