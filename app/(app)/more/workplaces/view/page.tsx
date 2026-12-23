'use client';
import * as React from 'react';
import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  MapPin,
  Users,
  CalendarDays,
  CheckSquare,
  FileSpreadsheet,
  Phone,
  UserPlus,
  Lock,
  Check,
  Search,
  PoundSterling,
  Plus,
  CheckCircle2,
} from 'lucide-react';
import { toast } from 'sonner';
import { db } from '@/lib/db/dexie';
import { enqueueOp } from '@/lib/sync/engine';
import { formatHM } from '@/lib/time';
import { useClientSession } from '@/lib/auth/use-session';
import { AppHeader } from '@/components/app/AppHeader';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PhoneField } from '@/components/forms/PhoneField';
import { MoneyField } from '@/components/forms/MoneyField';
import { NumberStepper } from '@/components/forms/NumberStepper';
import { SegmentedControl } from '@/components/forms/SegmentedControl';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerFooter,
} from '@/components/ui/drawer';
import {
  ShareLoginDrawer,
  type ShareLoginPayload,
} from '@/components/features/ShareLoginDrawer';
import { RosterGrid } from '@/components/features/roster/RosterGrid';
import { DayKanban } from '@/components/features/roster/DayKanban';
import { InteractiveMap } from '@/components/maps/InteractiveMap';
import { ReportExportPanel } from '@/components/features/reports/ReportExportPanel';
import type { Profile } from '@/lib/types';

function WorkplaceDetailInner() {
  const params = useSearchParams();
  const id = params.get('id') || '';
  const { session } = useClientSession();

  const isSupervisor = session?.role === 'supervisor';
  const canManageTeam =
    session?.role === 'supervisor' || session?.role === 'workplace_manager';

  const [addOpen, setAddOpen] = React.useState(false);
  const [addMode, setAddMode] = React.useState('new');
  const [memberQuery, setMemberQuery] = React.useState('');
  const [fullName, setFullName] = React.useState('');
  const [phone, setPhone] = React.useState('+44');
  const [email, setEmail] = React.useState('');
  const [hoursDay, setHoursDay] = React.useState(8);
  const [hoursWeek, setHoursWeek] = React.useState(40);
  const [payRate, setPayRate] = React.useState(14.5);
  const [billingRate, setBillingRate] = React.useState(22.0);
  const [saving, setSaving] = React.useState(false);
  const [shareData, setShareData] = React.useState<ShareLoginPayload | null>(null);
  const [shareOpen, setShareOpen] = React.useState(false);

  const workplace = useLiveQuery(() => db.workplaces.get(id), [id]);
  const wpMembers = useLiveQuery(
    () => db.workplace_members.where('workplace_id').equals(id).toArray(),
    [id],
  ) ?? [];
  const profiles = useLiveQuery(() => db.profiles.toArray(), []) ?? [];
  const shifts = useLiveQuery(
    () => db.shifts.where('[workplace_id+shift_date]').between([id, ''], [id, '\uffff']).toArray(),
    [id],
  ) ?? [];
  const tasks = useLiveQuery(
    () => db.tasks.where('[workplace_id+task_date]').between([id, ''], [id, '\uffff']).toArray(),
    [id],
  ) ?? [];
  const attendance = useLiveQuery(() => db.attendance.toArray(), []) ?? [];
  const payRates = useLiveQuery(() => db.pay_rates.toArray(), []) ?? [];
  const payItems = useLiveQuery(() => db.pay_items.toArray(), []) ?? [];

  if (!workplace) {
    return (
      <div>
        <AppHeader title="Workplace" backHref="/more/workplaces" />
        <p className="p-6 text-sm text-muted-foreground">Workplace not found.</p>
      </div>
    );
  }

  const assignedIds = new Set(wpMembers.map((l) => l.user_id));
  const assignedMembers = wpMembers
    .map((l) => profiles.find((p) => p.id === l.user_id))
    .filter(Boolean);
  const unassignedMembers = profiles.filter(
    (p) =>
      p.role === 'team_member' &&
      !assignedIds.has(p.id) &&
      (p.full_name.toLowerCase().includes(memberQuery.toLowerCase()) ||
        p.phone_e164.includes(memberQuery)),
  );

  const handleAssignExisting = async (userId: string, name: string) => {
    await db.workplace_members.put({
      id: `${workplace.id}:${userId}`,
      workplace_id: workplace.id,
      user_id: userId,
    });
    void enqueueOp('workplace_member.upsert', { workplace_id: workplace.id, user_id: userId });
    toast.success(`${name} added to ${workplace.name}`);
  };

  const handleCreateMember = async () => {
    if (!fullName.trim() || phone.length < 8) {
      toast.error('Please enter a name and valid UK phone number');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone,
          email,
          role: 'team_member',
          workplaceIds: [workplace.id],
          hoursPerDay: hoursDay,
          hoursPerWeek: hoursWeek,
          ...(isSupervisor
            ? {
                payRate,
                billingRates: [{ workplaceId: workplace.id, hourlyRate: billingRate }],
              }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Could not add team member');
        return;
      }

      const nowIso = new Date().toISOString();
      await db.profiles.put({
        id: data.userId,
        org_id: session!.orgId,
        role: 'team_member',
        full_name: fullName.trim(),
        phone_e164: data.phoneE164,
        email: email || null,
        avatar_path: null,
        timezone: workplace.timezone,
        theme: 'system',
        must_change_pin: true,
        is_active: true,
        hours_per_day: hoursDay,
        hours_per_week: hoursWeek,
        updated_at: nowIso,
      });

      await db.workplace_members.put({
        id: `${workplace.id}:${data.userId}`,
        workplace_id: workplace.id,
        user_id: data.userId,
      });

      if (isSupervisor) {
        await db.pay_rates.put({
          id: `pr-${data.userId}`,
          org_id: session!.orgId,
          user_id: data.userId,
          workplace_id: workplace.id,
          hourly_rate: payRate,
          effective_from: nowIso.slice(0, 10),
          effective_to: null,
        });
      }

      setAddOpen(false);
      setShareData({
        fullName: fullName.trim(),
        phoneE164: data.phoneE164,
        pinPlain: data.pinPlain,
      });
      setShareOpen(true);
      setFullName('');
      setPhone('+44');
      setEmail('');
      toast.success(`Added ${fullName.trim()} to ${workplace.name}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <AppHeader
        title={workplace.name}
        subtitle={workplace.address ?? workplace.timezone}
        backHref="/more/workplaces"
        rightSlot={
          canManageTeam ? (
            <Button size="sm" onClick={() => setAddOpen(true)}>
              <UserPlus className="h-4 w-4" />
              Add Team
            </Button>
          ) : null
        }
      />

      <div className="space-y-4 p-4">
        <Card>
          <CardContent className="p-4 space-y-3">
            <InteractiveMap
              lat={workplace.lat}
              lng={workplace.lng}
              radiusM={workplace.geofence_radius_m}
              heightClass="h-36"
            />
            <div className="flex items-center justify-between">
              <Badge variant="soft">
                <MapPin className="h-3.5 w-3.5" />
                Geofence {workplace.geofence_radius_m}m
              </Badge>
              <span className="text-xs font-semibold text-muted-foreground">{workplace.timezone}</span>
            </div>
            {workplace.contact_name ? (
              <div className="flex items-center justify-between rounded-2xl bg-muted/60 px-3.5 py-2.5 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">Main Contact</p>
                  <p className="font-bold">{workplace.contact_name}</p>
                </div>
                {workplace.contact_phone_e164 ? (
                  <Button asChild size="sm" variant="soft">
                    <a href={`tel:${workplace.contact_phone_e164}`}>
                      <Phone className="h-3.5 w-3.5" />
                      Call
                    </a>
                  </Button>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Tabs defaultValue="overview">
          <TabsList className="w-full overflow-x-auto no-scrollbar">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="team">Team ({assignedMembers.length})</TabsTrigger>
            <TabsTrigger value="roster">Roster</TabsTrigger>
            <TabsTrigger value="tasks">Tasks</TabsTrigger>
            <TabsTrigger value="reports">Reports</TabsTrigger>
            {isSupervisor ? <TabsTrigger value="payroll">Payroll</TabsTrigger> : null}
          </TabsList>

          <TabsContent value="overview" className="grid grid-cols-2 gap-3">
            <Card>
              <CardContent className="p-4">
                <Users className="h-5 w-5 text-primary mb-2" />
                <p className="text-2xl font-bold tabular-nums">{assignedMembers.length}</p>
                <p className="text-xs text-muted-foreground">Assigned staff</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <CalendarDays className="h-5 w-5 text-primary mb-2" />
                <p className="text-2xl font-bold tabular-nums">{shifts.length}</p>
                <p className="text-xs text-muted-foreground">Scheduled shifts</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <CheckSquare className="h-5 w-5 text-primary mb-2" />
                <p className="text-2xl font-bold tabular-nums">{tasks.length}</p>
                <p className="text-xs text-muted-foreground">Day tasks</p>
              </CardContent>
            </Card>
            <Link href={`/more/reports?workplaceId=${workplace.id}`}>
              <Card className="h-full">
                <CardContent className="p-4">
                  <FileSpreadsheet className="h-5 w-5 text-primary mb-2" />
                  <p className="text-sm font-bold">Export Report</p>
                  <p className="text-xs text-muted-foreground">PDF / XLSX / CSV</p>
                </CardContent>
              </Card>
            </Link>
            {canManageTeam ? (
              <Button
                variant="soft"
                className="col-span-2"
                onClick={() => setAddOpen(true)}
              >
                <UserPlus className="h-4 w-4" />
                Add Team Member to {workplace.name}
              </Button>
            ) : null}
          </TabsContent>

          <TabsContent value="team" className="space-y-2.5">
            {canManageTeam ? (
              <Button className="w-full" onClick={() => setAddOpen(true)}>
                <UserPlus className="h-4 w-4" />
                Add Team Member
              </Button>
            ) : null}
            {assignedMembers.map((m) => (
              <Link key={m!.id} href={`/teams/view?id=${m!.id}`} className="block">
                <Card>
                  <CardContent className="flex items-center justify-between p-4">
                    <div>
                      <p className="text-sm font-bold">{m!.full_name}</p>
                      <p className="text-xs text-muted-foreground">{m!.phone_e164}</p>
                    </div>
                    <Badge variant="soft">{m!.hours_per_week ?? 40}h/wk</Badge>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </TabsContent>

          <TabsContent value="roster" className="space-y-2">
            <RosterGrid
              role={session?.role ?? 'workplace_manager'}
              userId={session?.userId ?? ''}
              orgId={session?.orgId ?? workplace.org_id}
              workplace={workplace}
              members={assignedMembers.filter((m): m is Profile => Boolean(m))}
              shifts={shifts}
            />
          </TabsContent>

          <TabsContent value="tasks" className="space-y-3">
            <DayKanban
              role={session?.role ?? 'team_member'}
              userId={session?.userId ?? ''}
              orgId={session?.orgId ?? workplace.org_id}
              workplace={workplace}
              members={assignedMembers as Profile[]}
              tasks={tasks}
              attendance={attendance}
            />
          </TabsContent>

          <TabsContent value="reports" className="space-y-3">
            <ReportExportPanel
              scope="workplace"
              scopeRefId={workplace.id}
              scopeName={workplace.name}
              workplaceIdFilter={workplace.id}
            />
          </TabsContent>

          {isSupervisor ? (
            <TabsContent value="payroll" className="space-y-3">
              {(() => {
                const wpMemberIds = new Set(assignedMembers.map((m) => m!.id));
                const wpPayItems = payItems.filter(
                  (i) =>
                    wpMemberIds.has(i.user_id) ||
                    i.breakdown.some((b) => b.workplaceId === workplace.id),
                );
                const wpTotal = wpPayItems.reduce((s, i) => s + i.net, 0);

                const runWpPayroll = async () => {
                  const res = await fetch('/api/payroll/run', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      periodStart: '2026-12-01',
                      periodEnd: '2026-12-31',
                      includeFlagged: false,
                      members: assignedMembers.map((m) => ({
                        userId: m!.id,
                        segments: attendance
                          .filter(
                            (a) =>
                              a.user_id === m!.id &&
                              a.workplace_id === workplace.id &&
                              a.worked_minutes !== null,
                          )
                          .map((a) => ({
                            date: a.check_in_at.slice(0, 10),
                            workplaceId: workplace.id,
                            workplaceName: workplace.name,
                            workedMin: a.worked_minutes ?? 0,
                            lateMin: a.late_minutes,
                            status: a.status,
                          })),
                        rates: payRates
                          .filter((r) => r.user_id === m!.id)
                          .map((r) => ({
                            workplaceId: r.workplace_id,
                            hourly: r.hourly_rate,
                            from: r.effective_from,
                            to: r.effective_to,
                          })),
                      })),
                    }),
                  });
                  if (!res.ok) return;
                  const data = await res.json();
                  await db.pay_runs.put({
                    id: data.payRunId,
                    org_id: session!.orgId,
                    period_start: data.periodStart,
                    period_end: data.periodEnd,
                    status: 'draft',
                    created_at: new Date().toISOString(),
                  });
                  for (const item of data.items) {
                    await db.pay_items.put({
                      ...item,
                      pay_run_id: data.payRunId,
                      org_id: session!.orgId,
                      pay_date: null,
                      paid_at: null,
                      payment_method: null,
                      payment_ref: null,
                    });
                  }
                  toast.success(`Calculated payroll for ${workplace.name}`);
                };

                const settleWp = async () => {
                  const nowIso = new Date().toISOString();
                  for (const item of wpPayItems.filter((i) => i.status !== 'paid')) {
                    const patch = {
                      status: 'paid' as const,
                      paid_at: nowIso,
                      payment_method: 'Bank transfer',
                      payment_ref: `WP-${nowIso.slice(0, 10)}`,
                    };
                    await db.pay_items.update(item.id, patch);
                    void enqueueOp('pay_item.upsert', { ...item, ...patch });
                  }
                  toast.success(`Settled all payments for ${workplace.name}`);
                };

                return (
                  <>
                    <div className="flex items-center gap-2 rounded-2xl bg-primary-soft px-3.5 py-2 text-xs font-bold text-primary">
                      <Lock className="h-3.5 w-3.5" />
                      <span>Workplace-Wise Payroll (Supervisor Only)</span>
                    </div>

                    <Card className="rounded-2xl bg-primary text-primary-foreground border-0">
                      <CardContent className="p-4 flex items-center justify-between">
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wider text-white/75">
                            Site Net Payroll
                          </p>
                          <p className="text-2xl font-bold tabular-nums">£{wpTotal.toFixed(2)}</p>
                        </div>
                        <PoundSterling className="h-7 w-7 text-white/75" />
                      </CardContent>
                    </Card>

                    <div className="grid grid-cols-2 gap-2">
                      <Button variant="outline" onClick={() => void runWpPayroll()}>
                        <Plus className="h-4 w-4" />
                        Run Site Pay
                      </Button>
                      <Button
                        className="bg-emerald-600 hover:bg-emerald-700"
                        onClick={() => void settleWp()}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Settle Site
                      </Button>
                    </div>

                    {wpPayItems.map((item) => {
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
                  </>
                );
              })()}
            </TabsContent>
          ) : null}
        </Tabs>
      </div>

      {/* Add Team Member to Workplace Sheet */}
      <Drawer open={addOpen} onOpenChange={setAddOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle className="flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-primary" />
              Add Team to {workplace.name}
            </DrawerTitle>
            <DrawerDescription>
              Create a new team member or assign an existing member to this site.
            </DrawerDescription>
          </DrawerHeader>

          <div className="space-y-4 py-2">
            <SegmentedControl
              value={addMode}
              onChange={setAddMode}
              options={[
                { value: 'new', label: 'Create New' },
                { value: 'existing', label: `Assign Existing (${unassignedMembers.length})` },
              ]}
            />

            {addMode === 'new' ? (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label>Full Name</Label>
                  <Input
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Jordan Taylor"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Phone Number</Label>
                  <PhoneField value={phone} onChange={setPhone} />
                </div>

                <div className="space-y-1.5">
                  <Label>Email (optional)</Label>
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="jordan@example.com"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Hours / Day</Label>
                    <NumberStepper value={hoursDay} onChange={setHoursDay} max={24} step={0.5} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Hours / Week</Label>
                    <NumberStepper value={hoursWeek} onChange={setHoursWeek} max={100} step={1} />
                  </div>
                </div>

                {isSupervisor ? (
                  <div className="rounded-2xl border border-primary/20 bg-primary-soft/40 p-3.5 space-y-3">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-primary">
                      <Lock className="h-3.5 w-3.5" />
                      <span>Supervisor-Only Rates (Protected by RLS)</span>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label>Pay Rate (£/h)</Label>
                        <MoneyField value={payRate} onChange={setPayRate} />
                      </div>
                      <div className="space-y-1">
                        <Label>Billing Rate (£/h)</Label>
                        <MoneyField value={billingRate} onChange={setBillingRate} />
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="relative">
                  <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={memberQuery}
                    onChange={(e) => setMemberQuery(e.target.value)}
                    placeholder="Search team by name or mobile..."
                    className="h-11 pl-10 text-sm"
                  />
                </div>
                {unassignedMembers.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    {memberQuery
                      ? 'No matching team members found.'
                      : `All team members are already assigned to ${workplace.name}.`}
                  </p>
                ) : (
                  unassignedMembers.map((m) => (
                    <Card key={m.id}>
                      <CardContent className="flex items-center justify-between gap-3 p-3.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar className="h-10 w-10 shrink-0">
                            <AvatarFallback>
                              {m.full_name
                                .split(' ')
                                .map((n) => n[0])
                                .join('')
                                .slice(0, 2)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold">{m.full_name}</p>
                            <p className="truncate text-xs text-muted-foreground tabular-nums">
                              {m.phone_e164}
                            </p>
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant="soft"
                          className="shrink-0"
                          onClick={() => void handleAssignExisting(m.id, m.full_name)}
                        >
                          <Check className="h-4 w-4" />
                          Assign
                        </Button>
                      </CardContent>
                    </Card>
                  ))
                )}
              </div>
            )}
          </div>

          <DrawerFooter>
            {addMode === 'new' ? (
              <Button size="lg" className="w-full" disabled={saving} onClick={handleCreateMember}>
                {saving ? 'Creating...' : 'Create Member & Generate PIN'}
              </Button>
            ) : (
              <Button size="lg" variant="outline" className="w-full" onClick={() => setAddOpen(false)}>
                Done
              </Button>
            )}
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      <ShareLoginDrawer open={shareOpen} onOpenChange={setShareOpen} data={shareData} />
    </div>
  );
}

export default function WorkplaceDetailPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading...</div>}>
      <WorkplaceDetailInner />
    </Suspense>
  );
}
