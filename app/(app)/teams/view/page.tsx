'use client';
import * as React from 'react';
import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { format, addDays } from 'date-fns';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  KeyRound,
  Phone,
  MessageCircle,
  Lock,
  Clock,
  Bell,
  Building2,
  CalendarPlus,
  Ban,
  CheckCircle2,
  Eye,
  PoundSterling,
  AlertTriangle,
  Receipt,
  Send,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { playAlertSound } from '@/lib/sound';
import { db } from '@/lib/db/dexie';
import { enqueueOp } from '@/lib/sync/engine';
import { useClientSession } from '@/lib/auth/use-session';
import { AppHeader } from '@/components/app/AppHeader';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatHM, toDecimalHours } from '@/lib/time';
import type { PayItem, PayRate, PaymentRequest } from '@/lib/types';
import {
  ShareLoginDrawer,
  type ShareLoginPayload,
} from '@/components/features/ShareLoginDrawer';
import { RosterGrid } from '@/components/features/roster/RosterGrid';
import { ReportExportPanel } from '@/components/features/reports/ReportExportPanel';
import { SelectField, MultiSelectField } from '@/components/forms/SelectField';
import { DateField } from '@/components/forms/DateField';
import { TimeField } from '@/components/forms/TimeField';
import { SwitchRow } from '@/components/forms/SegmentedControl';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerFooter,
} from '@/components/ui/drawer';

function MemberDetailInner() {
  const router = useRouter();
  const params = useSearchParams();
  const id = params.get('id') || '';
  const { session } = useClientSession();
  const isSupervisor = session?.role === 'supervisor';
  const canManage = isSupervisor || session?.role === 'workplace_manager';

  const [shareData, setShareData] = React.useState<ShareLoginPayload | null>(null);
  const [shareOpen, setShareOpen] = React.useState(false);
  const [selectedWpId, setSelectedWpId] = React.useState('');

  // Quick Notify Sheet
  const [notifyOpen, setNotifyOpen] = React.useState(false);
  const [notifyTitle, setNotifyTitle] = React.useState('');
  const [notifyBody, setNotifyBody] = React.useState('');
  const [notifyUrgent, setNotifyUrgent] = React.useState(false);

  // Assign Workplace Sheet
  const [assignOpen, setAssignOpen] = React.useState(false);
  const [assignWpIds, setAssignWpIds] = React.useState<string[]>([]);

  // Quick Add Roster Shift Sheet
  const [shiftOpen, setShiftOpen] = React.useState(false);
  const [shiftWpId, setShiftWpId] = React.useState('');
  const [shiftDate, setShiftDate] = React.useState<Date>(new Date());
  const [shiftStart, setShiftStart] = React.useState('09:00');
  const [shiftEnd, setShiftEnd] = React.useState('17:00');
  const [shiftNote, setShiftNote] = React.useState('');

  const member = useLiveQuery(() => db.profiles.get(id), [id]);
  const shifts = useLiveQuery(
    () => db.shifts.where('user_id').equals(id).toArray(),
    [id],
  ) ?? [];
  const attendance = useLiveQuery(
    () => db.attendance.where('user_id').equals(id).toArray(),
    [id],
  ) ?? [];
  const wpLinks = useLiveQuery(
    () => db.workplace_members.where('user_id').equals(id).toArray(),
    [id],
  ) ?? [];
  const workplaces = useLiveQuery(() => db.workplaces.toArray(), []) ?? [];
  const payRates = useLiveQuery(
    () => (isSupervisor ? db.pay_rates.where('user_id').equals(id).toArray() : Promise.resolve([] as PayRate[])),
    [id, isSupervisor],
  ) ?? [];
  const payItems = useLiveQuery(
    () => (isSupervisor ? db.pay_items.where('user_id').equals(id).toArray() : Promise.resolve([] as PayItem[])),
    [id, isSupervisor],
  ) ?? [];
  const paymentRequests = useLiveQuery(
    () => (isSupervisor ? db.payment_requests.where('user_id').equals(id).toArray() : Promise.resolve([] as PaymentRequest[])),
    [id, isSupervisor],
  ) ?? [];

  if (!member) {
    return (
      <div>
        <AppHeader title="Member" backHref="/teams" />
        <p className="p-6 text-sm text-muted-foreground">Member not found.</p>
      </div>
    );
  }

  const assignedWorkplaces = wpLinks
    .map((l) => workplaces.find((w) => w.id === l.workplace_id))
    .filter(Boolean);
  const openAtt = attendance.find((a) => !a.check_out_at);
  const totalMinutes = attendance.reduce((acc, a) => acc + (a.worked_minutes ?? 0), 0);
  const lateCount = attendance.filter((a) => a.late_minutes > 0).length;

  const paidTotal = payItems.filter((i) => i.status === 'paid').reduce((s, i) => s + i.net, 0);
  const unpaidItems = payItems.filter((i) => i.status !== 'paid');
  const unpaidTotal = unpaidItems.reduce((s, i) => s + i.net, 0);
  const pendingReqs = paymentRequests.filter((r) => r.status !== 'paid');

  const handleResetPin = async () => {
    const res = await fetch(`/api/users/${member.id}/reset-pin`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || 'Could not reset PIN');
      return;
    }
    setShareData({
      fullName: member.full_name,
      phoneE164: member.phone_e164,
      pinPlain: data.pinPlain,
    });
    setShareOpen(true);
    toast.success('New temporary PIN generated');
  };

  const handleImpersonate = async () => {
    if (!isSupervisor || !session || member.role === 'supervisor') return;
    const res = await fetch('/api/auth/impersonate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'start',
        targetUserId: member.id,
        targetRole: member.role,
        targetFullName: member.full_name,
        targetPhone: member.phone_e164,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || 'Could not impersonate user');
      return;
    }
    const existingSup = localStorage.getItem('shiftpilot_impersonator') || localStorage.getItem('shiftpilot_session');
    if (existingSup) {
      localStorage.setItem('shiftpilot_impersonator', existingSup);
    }
    localStorage.setItem(
      'shiftpilot_session',
      JSON.stringify({
        userId: data.userId,
        orgId: data.orgId,
        role: data.role,
        fullName: data.fullName,
        phone: data.phone,
        mustChangePin: false,
      }),
    );
    window.dispatchEvent(new CustomEvent('sp-impersonation-changed'));
    toast.success(`Now viewing as ${member.full_name}`);
    router.replace('/dashboard');
  };

  const handleDeleteMember = async () => {
    if (!isSupervisor || member.role === 'supervisor') return;
    await Promise.all([
      db.profiles.delete(member.id),
      db.workplace_members.where('user_id').equals(member.id).delete(),
      db.shifts.where('user_id').equals(member.id).delete(),
    ]);
    void enqueueOp('profile.delete', { id: member.id });
    toast.success(`Removed ${member.full_name}`);
    router.replace('/teams');
  };

  const handleToggleSuspend = async () => {
    const nextActive = !member.is_active;
    const nowIso = new Date().toISOString();
    await db.profiles.update(member.id, {
      is_active: nextActive,
      updated_at: nowIso,
    });
    void enqueueOp('profile.update', { id: member.id, is_active: nextActive, updated_at: nowIso });
    toast.success(
      nextActive
        ? `${member.full_name} reactivated for login`
        : `${member.full_name} suspended from login`,
    );
  };

  const handleSendNotification = async () => {
    if (!notifyTitle.trim() || !notifyBody.trim()) {
      toast.error('Enter a title and message');
      return;
    }
    await fetch('/api/notify/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: notifyTitle.trim(),
        body: notifyBody.trim(),
        priority: notifyUrgent ? 'urgent' : 'normal',
        audience: 'user',
        audienceRef: member.id,
      }),
    });
    const nowIso = new Date().toISOString();
    await db.notifications.put({
      id: crypto.randomUUID(),
      org_id: member.org_id,
      sender_id: session?.userId ?? null,
      kind: 'message',
      title: notifyTitle.trim(),
      body: notifyBody.trim(),
      priority: notifyUrgent ? 'urgent' : 'normal',
      audience: 'user',
      audience_ref: member.id,
      deep_link: '/notifications',
      send_email: false,
      scheduled_at: null,
      status: 'sent',
      sent_at: nowIso,
      created_at: nowIso,
      read_at: null,
      acknowledged_at: null,
    });
    setNotifyOpen(false);
    setNotifyTitle('');
    setNotifyBody('');
    playAlertSound(notifyUrgent ? 'urgent' : 'success');
    toast.success(`Notification sent to ${member.full_name}`);
  };

  const openAssignWorkplaces = () => {
    setAssignWpIds(wpLinks.map((l) => l.workplace_id));
    setAssignOpen(true);
  };

  const saveWorkplaceAssignments = async () => {
    await db.workplace_members.where('user_id').equals(member.id).delete();
    for (const wid of assignWpIds) {
      await db.workplace_members.put({
        id: `${wid}:${member.id}`,
        workplace_id: wid,
        user_id: member.id,
      });
      void enqueueOp('workplace_member.upsert', { workplace_id: wid, user_id: member.id });
    }
    setAssignOpen(false);
    toast.success('Workplace assignments updated');
  };

  const handleQuickAddShift = async () => {
    const wid = shiftWpId || workplaces[0]?.id;
    if (!wid) return;
    const dStr = format(shiftDate, 'yyyy-MM-dd');
    const endDStr = shiftEnd <= shiftStart ? format(addDays(shiftDate, 1), 'yyyy-MM-dd') : dStr;
    const newShift = {
      id: crypto.randomUUID(),
      org_id: member.org_id,
      workplace_id: wid,
      user_id: member.id,
      template_id: null,
      shift_date: dStr,
      start_at: `${dStr}T${shiftStart}:00.000Z`,
      end_at: `${endDStr}T${shiftEnd}:00.000Z`,
      break_minutes: 30,
      source: 'manual' as const,
      status: 'scheduled' as const,
      roster_track: 'manager' as const,
      note: shiftNote.trim() || null,
      updated_at: new Date().toISOString(),
    };
    await db.shifts.put(newShift);
    void enqueueOp('shift.upsert', newShift);
    setShiftOpen(false);
    setShiftNote('');
    toast.success('Shift added to roster');
  };

  const handleRunMemberPayroll = async () => {
    if (!session) return;
    const res = await fetch('/api/payroll/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        periodStart: '2026-12-01',
        periodEnd: '2026-12-31',
        includeFlagged: false,
        members: [
          {
            userId: member.id,
            segments: attendance
              .filter((a) => a.user_id === member.id && a.worked_minutes !== null)
              .map((a) => ({
                date: a.check_in_at.slice(0, 10),
                workplaceId: a.workplace_id,
                workplaceName: workplaces.find((w) => w.id === a.workplace_id)?.name,
                workedMin: a.worked_minutes ?? 0,
                lateMin: a.late_minutes,
                status: a.status,
              })),
            rates: payRates.map((r) => ({
              workplaceId: r.workplace_id,
              hourly: r.hourly_rate,
              from: r.effective_from,
              to: r.effective_to,
            })),
          },
        ],
      }),
    });
    if (!res.ok) return;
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
    toast.success(`Calculated payroll for ${member.full_name}`);
  };

  const handleSettleAllPayments = async () => {
    const nowIso = new Date().toISOString();
    for (const item of unpaidItems) {
      const patch = {
        status: 'paid' as const,
        paid_at: nowIso,
        payment_method: 'Bank transfer',
        payment_ref: `SETTLE-${nowIso.slice(0, 10)}`,
      };
      await db.pay_items.update(item.id, patch);
      void enqueueOp('pay_item.upsert', { ...item, ...patch });
    }
    for (const req of pendingReqs) {
      await db.payment_requests.update(req.id, { status: 'paid' });
      void enqueueOp('payment_request.upsert', { ...req, status: 'paid' });
    }
    toast.success(`Settled all payments for ${member.full_name}`);
  };

  return (
    <div className="space-y-3 pb-4">
      <AppHeader title={member.full_name} subtitle={member.phone_e164} backHref="/teams" />

      <div className="space-y-3 px-3.5">
        {/* Profile & Status Card */}
        <Card className="rounded-2xl">
          <CardContent className="p-4 flex items-center gap-3.5">
            <Avatar
              className={`h-14 w-14 text-lg ring-2 ring-offset-2 ring-offset-background ${
                !member.is_active
                  ? 'ring-danger'
                  : openAtt
                    ? 'ring-emerald-500'
                    : 'ring-primary/40'
              }`}
            >
              <AvatarFallback>
                {member.full_name
                  .split(' ')
                  .map((n) => n[0])
                  .join('')
                  .slice(0, 2)}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold truncate">{member.full_name}</h2>
                {!member.is_active ? (
                  <Badge variant="danger">Suspended</Badge>
                ) : openAtt ? (
                  <Badge variant="success">On Shift</Badge>
                ) : null}
              </div>
              <p className="text-xs text-muted-foreground">{member.email || 'No email set'}</p>
              <div className="mt-1.5 flex flex-wrap gap-1">
                <Badge variant="soft">{member.hours_per_week ?? 40}h/wk</Badge>
                <Badge variant="secondary">{assignedWorkplaces.length} sites</Badge>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Quick Actions */}
        <div className="grid grid-cols-3 gap-2">
          <Button asChild variant="outline" size="sm">
            <a href={`tel:${member.phone_e164}`}>
              <Phone className="h-3.5 w-3.5" />
              Call
            </a>
          </Button>
          <Button asChild variant="outline" size="sm">
            <a
              href={`https://wa.me/${member.phone_e164.replace(/\D/g, '')}`}
              target="_blank"
              rel="noreferrer"
            >
              <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
              WhatsApp
            </a>
          </Button>
          {canManage ? (
            <Button variant="soft" size="sm" onClick={() => setNotifyOpen(true)}>
              <Bell className="h-3.5 w-3.5" />
              Notify
            </Button>
          ) : null}
          {canManage ? (
            <Button variant="outline" size="sm" onClick={openAssignWorkplaces}>
              <Building2 className="h-3.5 w-3.5" />
              Assign Site
            </Button>
          ) : null}
          {isSupervisor ? (
            <>
              {member.role !== 'supervisor' ? (
                <Button variant="soft" size="sm" onClick={() => void handleImpersonate()}>
                  <Eye className="h-3.5 w-3.5" />
                  Impersonate
                </Button>
              ) : null}
              <Button variant="outline" size="sm" onClick={handleResetPin}>
                <KeyRound className="h-3.5 w-3.5" />
                Reset PIN
              </Button>
              <Button
                variant={member.is_active ? 'outline' : 'soft'}
                size="sm"
                className={member.is_active ? 'text-danger border-danger/30' : 'text-emerald-600'}
                onClick={() => void handleToggleSuspend()}
              >
                {member.is_active ? (
                  <>
                    <Ban className="h-3.5 w-3.5" />
                    Suspend
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Activate
                  </>
                )}
              </Button>
              {member.role !== 'supervisor' ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="text-danger border-danger/30"
                  onClick={() => void handleDeleteMember()}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </Button>
              ) : null}
            </>
          ) : null}
        </div>

        <Tabs defaultValue="overview">
          <TabsList className="w-full overflow-x-auto no-scrollbar">
            <TabsTrigger value="overview">Dashboard</TabsTrigger>
            <TabsTrigger value="roster">Roster ({shifts.length})</TabsTrigger>
            <TabsTrigger value="attendance">Attendance</TabsTrigger>
            {isSupervisor ? <TabsTrigger value="finance">Finance</TabsTrigger> : null}
          </TabsList>

          {/* MEMBER DASHBOARD TAB */}
          <TabsContent value="overview" className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <Card className="rounded-2xl">
                <CardContent className="p-3">
                  <p className="text-[10px] font-bold uppercase text-muted-foreground">Worked</p>
                  <p className="text-lg font-bold tabular-nums">{formatHM(totalMinutes)}</p>
                  <p className="text-[10px] text-muted-foreground">
                    {toDecimalHours(totalMinutes).toFixed(1)}h dec
                  </p>
                </CardContent>
              </Card>
              <Card className="rounded-2xl">
                <CardContent className="p-3">
                  <p className="text-[10px] font-bold uppercase text-muted-foreground">Shifts</p>
                  <p className="text-lg font-bold tabular-nums">{shifts.length}</p>
                  <p className="text-[10px] text-muted-foreground">Scheduled</p>
                </CardContent>
              </Card>
              <Card className="rounded-2xl">
                <CardContent className="p-3">
                  <p className="text-[10px] font-bold uppercase text-muted-foreground">Late</p>
                  <p className="text-lg font-bold text-amber-600 tabular-nums">{lateCount}</p>
                  <p className="text-[10px] text-muted-foreground">Occurrences</p>
                </CardContent>
              </Card>
            </div>

            {isSupervisor ? (
              <div className="grid grid-cols-2 gap-2">
                <Card className="rounded-2xl bg-primary-soft/30 border-primary/20">
                  <CardContent className="p-3">
                    <p className="text-[10px] font-bold uppercase text-muted-foreground">Paid</p>
                    <p className="text-xl font-bold text-emerald-600 tabular-nums">
                      £{paidTotal.toFixed(2)}
                    </p>
                  </CardContent>
                </Card>
                <Card className="rounded-2xl">
                  <CardContent className="p-3">
                    <p className="text-[10px] font-bold uppercase text-muted-foreground">
                      Unpaid / Due
                    </p>
                    <p className="text-xl font-bold text-primary tabular-nums">
                      £{unpaidTotal.toFixed(2)}
                    </p>
                  </CardContent>
                </Card>
              </div>
            ) : null}

            <Card className="rounded-2xl">
              <CardContent className="p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Assigned Workplaces ({assignedWorkplaces.length})
                  </p>
                  {canManage ? (
                    <button
                      type="button"
                      onClick={openAssignWorkplaces}
                      className="text-xs font-bold text-primary cursor-pointer"
                    >
                      Edit
                    </button>
                  ) : null}
                </div>
                {assignedWorkplaces.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Not assigned to any workplace yet.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {assignedWorkplaces.map((w) => (
                      <Badge key={w!.id} variant="soft">
                        {w!.name}
                      </Badge>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ROSTER TAB */}
          <TabsContent value="roster" className="space-y-3">
            {isSupervisor ? (
              <Button
                className="w-full"
                onClick={() => {
                  setShiftWpId(selectedWpId || workplaces[0]?.id || '');
                  setShiftOpen(true);
                }}
              >
                <CalendarPlus className="h-4 w-4" />
                Add New Roster Shift
              </Button>
            ) : null}

            {workplaces.length > 0 ? (
              <SelectField
                value={selectedWpId || workplaces[0].id}
                onChange={setSelectedWpId}
                options={workplaces.map((w) => ({
                  value: w.id,
                  label: w.name,
                  sublabel: w.address ?? undefined,
                }))}
                title="Select Workplace"
              />
            ) : null}

            <RosterGrid
              role={session?.role ?? 'workplace_manager'}
              userId={session?.userId ?? ''}
              orgId={session?.orgId ?? member.org_id}
              workplace={workplaces.find((w) => w.id === selectedWpId) ?? workplaces[0]}
              members={[member]}
              shifts={shifts}
            />
          </TabsContent>

          {/* ATTENDANCE TAB */}
          <TabsContent value="attendance" className="space-y-3">
            <ReportExportPanel
              scope="team"
              scopeRefId={member.id}
              scopeName={member.full_name}
              defaultRecipientEmail={member.email}
              memberIdsFilter={[member.id]}
            />
            {attendance.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No attendance records yet.</p>
            ) : (
              attendance.map((a) => {
                const wp = workplaces.find((w) => w.id === a.workplace_id);
                return (
                  <Card key={a.id} className="rounded-2xl">
                    <CardContent className="flex items-center justify-between p-3.5">
                      <div>
                        <p className="text-sm font-bold">{wp?.name ?? 'Workplace'}</p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {new Date(a.check_in_at).toLocaleString('en-GB', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}
                        </p>
                        {a.late_minutes > 0 ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-600">
                            <AlertTriangle className="h-3 w-3" /> +{a.late_minutes}m late
                          </span>
                        ) : null}
                      </div>
                      <div className="text-right">
                        <Badge
                          variant={
                            a.status === 'flagged'
                              ? 'warning'
                              : a.status === 'rejected'
                                ? 'danger'
                                : 'success'
                          }
                        >
                          {a.status}
                        </Badge>
                        <p className="mt-1 text-xs font-bold tabular-nums">
                          {a.worked_minutes !== null ? formatHM(a.worked_minutes) : 'Open'}
                        </p>
                      </div>
                    </CardContent>
                  </Card>
                );
              })
            )}
          </TabsContent>

          {/* FINANCE & TRANSACTIONS TAB (SUPERVISOR ONLY) */}
          {isSupervisor ? (
            <TabsContent value="finance" className="space-y-3">
              <div className="flex items-center gap-2 rounded-2xl bg-primary-soft px-3.5 py-2 text-xs font-bold text-primary">
                <Lock className="h-3.5 w-3.5" />
                <span>Supervisor-Only Finance &amp; Rates</span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" onClick={() => void handleRunMemberPayroll()}>
                  <Clock className="h-4 w-4" />
                  Run Pay
                </Button>
                <Button
                  className="bg-emerald-600 hover:bg-emerald-700"
                  disabled={unpaidItems.length === 0 && pendingReqs.length === 0}
                  onClick={() => void handleSettleAllPayments()}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Settle (£{unpaidTotal.toFixed(2)})
                </Button>
              </div>

              <div className="space-y-2">
                <Label>Pay Rates</Label>
                {payRates.map((r) => (
                  <Card key={r.id} className="rounded-2xl">
                    <CardContent className="flex items-center justify-between p-3.5">
                      <div>
                        <p className="text-sm font-bold">Hourly Pay Rate</p>
                        <p className="text-xs text-muted-foreground">
                          Effective from {r.effective_from}
                        </p>
                      </div>
                      <span className="text-lg font-bold text-primary tabular-nums">
                        £{r.hourly_rate.toFixed(2)}/h
                      </span>
                    </CardContent>
                  </Card>
                ))}
              </div>

              <div className="space-y-2">
                <Label>Transactions &amp; Pay Items ({payItems.length})</Label>
                {payItems.length === 0 ? (
                  <p className="py-4 text-center text-xs text-muted-foreground">
                    No pay transactions yet.
                  </p>
                ) : (
                  payItems.map((tx) => (
                    <Card key={tx.id} className="rounded-2xl">
                      <CardContent className="flex items-center justify-between p-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-soft text-primary">
                            <Receipt className="h-4 w-4" />
                          </div>
                          <div>
                            <p className="text-sm font-bold tabular-nums">
                              {formatHM(tx.minutes_worked)} worked
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {tx.payment_method ?? 'Bank transfer'}
                              {tx.payment_ref ? ` · ${tx.payment_ref}` : ''}
                            </p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-bold text-primary tabular-nums">
                            £{tx.net.toFixed(2)}
                          </p>
                          <Badge
                            variant={
                              tx.status === 'paid'
                                ? 'success'
                                : tx.status === 'scheduled'
                                  ? 'soft'
                                  : 'warning'
                            }
                            className="text-[10px]"
                          >
                            {tx.status}
                          </Badge>
                        </div>
                      </CardContent>
                    </Card>
                  ))
                )}
              </div>

              {paymentRequests.length > 0 ? (
                <div className="space-y-2">
                  <Label>Payment Requests ({paymentRequests.length})</Label>
                  {paymentRequests.map((req) => (
                    <Card key={req.id} className="rounded-2xl">
                      <CardContent className="flex items-center justify-between p-3.5">
                        <div>
                          <p className="text-sm font-bold tabular-nums">
                            <PoundSterling className="inline h-3.5 w-3.5" />
                            {req.amount.toFixed(2)}
                          </p>
                          <p className="text-xs text-muted-foreground">{req.note}</p>
                        </div>
                        <Badge variant={req.status === 'paid' ? 'success' : 'warning'}>
                          {req.status}
                        </Badge>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              ) : null}
            </TabsContent>
          ) : null}
        </Tabs>
      </div>

      {/* Send Notification Sheet */}
      <Drawer open={notifyOpen} onOpenChange={setNotifyOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Notify {member.full_name}</DrawerTitle>
            <DrawerDescription>Send a direct push &amp; in-app notification.</DrawerDescription>
          </DrawerHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Title</Label>
              <Input
                value={notifyTitle}
                onChange={(e) => setNotifyTitle(e.target.value)}
                placeholder="e.g. Shift reminder or update"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Message</Label>
              <Textarea
                value={notifyBody}
                onChange={(e) => setNotifyBody(e.target.value)}
                placeholder="Write your message..."
              />
            </div>
            <SwitchRow
              label="Urgent alert"
              description="Requires acknowledgement"
              checked={notifyUrgent}
              onCheckedChange={setNotifyUrgent}
            />
          </div>
          <DrawerFooter>
            <Button size="lg" className="w-full" onClick={() => void handleSendNotification()}>
              <Send className="h-4 w-4" />
              Send Notification
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      {/* Assign Workplace Sheet */}
      <Drawer open={assignOpen} onOpenChange={setAssignOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Assign Workplaces</DrawerTitle>
            <DrawerDescription>
              Select which workplaces {member.full_name} is assigned to.
            </DrawerDescription>
          </DrawerHeader>
          <div className="space-y-4 py-2">
            <MultiSelectField
              values={assignWpIds}
              onChange={setAssignWpIds}
              searchable
              searchPlaceholder="Search workplaces..."
              title="Workplaces"
              options={workplaces.map((w) => ({
                value: w.id,
                label: w.name,
                sublabel: w.address ?? undefined,
              }))}
            />
          </div>
          <DrawerFooter>
            <Button size="lg" className="w-full" onClick={() => void saveWorkplaceAssignments()}>
              Save Workplaces
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      {/* Quick Add Roster Shift Sheet */}
      <Drawer open={shiftOpen} onOpenChange={setShiftOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Add Shift · {member.full_name}</DrawerTitle>
            <DrawerDescription>Schedule a new shift directly to the roster.</DrawerDescription>
          </DrawerHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Workplace</Label>
              <SelectField
                value={shiftWpId}
                onChange={setShiftWpId}
                options={workplaces.map((w) => ({
                  value: w.id,
                  label: w.name,
                  sublabel: w.address ?? undefined,
                }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Date</Label>
              <DateField value={shiftDate} onChange={setShiftDate} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Start Time</Label>
                <TimeField value={shiftStart} onChange={setShiftStart} label="Start Time" />
              </div>
              <div className="space-y-1.5">
                <Label>End Time</Label>
                <TimeField value={shiftEnd} onChange={setShiftEnd} label="End Time" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Note (optional)</Label>
              <Input
                value={shiftNote}
                onChange={(e) => setShiftNote(e.target.value)}
                placeholder="e.g. Reception cover"
              />
            </div>
          </div>
          <DrawerFooter>
            <Button size="lg" className="w-full" onClick={() => void handleQuickAddShift()}>
              <Clock className="h-4 w-4" />
              Add Shift to Roster
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      <ShareLoginDrawer open={shareOpen} onOpenChange={setShareOpen} data={shareData} />
    </div>
  );
}

export default function MemberDetailPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading...</div>}>
      <MemberDetailInner />
    </Suspense>
  );
}
