'use client';
import * as React from 'react';
import Link from 'next/link';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Search,
  Plus,
  Phone,
  Bell,
  Lock,
  ChevronRight,
  Users,
  UserPlus,
} from 'lucide-react';
import { toast } from 'sonner';
import { playAlertSound } from '@/lib/sound';
import { db } from '@/lib/db/dexie';
import { enqueueOp } from '@/lib/sync/engine';
import { useClientSession } from '@/lib/auth/use-session';
import { AppHeader } from '@/components/app/AppHeader';
import { PersonAvatar } from '@/components/app/PersonAvatar';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { SegmentedControl } from '@/components/forms/SegmentedControl';
import { PhoneField } from '@/components/forms/PhoneField';
import { MoneyField } from '@/components/forms/MoneyField';
import { NumberStepper } from '@/components/forms/NumberStepper';
import { MultiSelectField } from '@/components/forms/SelectField';
import { Label } from '@/components/ui/label';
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

export default function TeamsPage() {
  const { session } = useClientSession();
  const [tab, setTab] = React.useState('members');
  const [search, setSearch] = React.useState('');
  const [addOpen, setAddOpen] = React.useState(false);
  const [groupOpen, setGroupOpen] = React.useState(false);
  const [shareData, setShareData] = React.useState<ShareLoginPayload | null>(null);
  const [shareOpen, setShareOpen] = React.useState(false);

  // Add Member form state
  const [fullName, setFullName] = React.useState('');
  const [gender, setGender] = React.useState<'male' | 'female'>('male');
  const [phone, setPhone] = React.useState('+44');
  const [email, setEmail] = React.useState('');
  const [wpIds, setWpIds] = React.useState<string[]>([]);
  const [hoursDay, setHoursDay] = React.useState(8);
  const [hoursWeek, setHoursWeek] = React.useState(40);
  const [payRate, setPayRate] = React.useState(14.5);
  const [billingRate, setBillingRate] = React.useState(22.0);
  const [saving, setSaving] = React.useState(false);

  // Group form state
  const [groupName, setGroupName] = React.useState('');
  const [groupMembers, setGroupMembers] = React.useState<string[]>([]);

  const profiles = useLiveQuery(() => db.profiles.toArray(), []) ?? [];
  const workplaces = useLiveQuery(() => db.workplaces.toArray(), []) ?? [];
  const wpLinks = useLiveQuery(() => db.workplace_members.toArray(), []) ?? [];
  const mgrLinks = useLiveQuery(() => db.workplace_managers.toArray(), []) ?? [];
  const groups = useLiveQuery(() => db.groups.toArray(), []) ?? [];
  const attendance = useLiveQuery(() => db.attendance.toArray(), []) ?? [];

  const isSupervisor = session?.role === 'supervisor';

  // Scope for workplace managers
  const managedWpIds = React.useMemo(() => {
    if (!session || isSupervisor) return new Set(workplaces.map((w) => w.id));
    return new Set(
      mgrLinks.filter((l) => l.user_id === session.userId).map((l) => l.workplace_id),
    );
  }, [session, isSupervisor, workplaces, mgrLinks]);

  const members = React.useMemo(() => {
    return profiles
      .filter((p) => p.role === 'team_member')
      .filter((p) => {
        if (isSupervisor) return true;
        return wpLinks.some(
          (l) => l.user_id === p.id && managedWpIds.has(l.workplace_id),
        );
      })
      .filter(
        (p) =>
          p.full_name.toLowerCase().includes(search.toLowerCase()) ||
          p.phone_e164.includes(search),
      );
  }, [profiles, isSupervisor, wpLinks, managedWpIds, search]);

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
          gender,
          workplaceIds: wpIds,
          hoursPerDay: hoursDay,
          hoursPerWeek: hoursWeek,
          payRate,
          billingRates: wpIds.map((wid) => ({ workplaceId: wid, hourlyRate: billingRate })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Could not create member');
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
        gender,
        timezone: 'Europe/London',
        theme: 'system',
        must_change_pin: true,
        is_active: true,
        hours_per_day: hoursDay,
        hours_per_week: hoursWeek,
        updated_at: nowIso,
      });

      for (const wid of wpIds) {
        await db.workplace_members.put({
          id: `${wid}:${data.userId}`,
          workplace_id: wid,
          user_id: data.userId,
        });
      }

      await db.pay_rates.put({
        id: `pr-${data.userId}`,
        org_id: session!.orgId,
        user_id: data.userId,
        workplace_id: null,
        hourly_rate: payRate,
        effective_from: nowIso.slice(0, 10),
        effective_to: null,
      });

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
      setWpIds([]);
      toast.success('Team member added');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateGroup = async () => {
    if (!groupName.trim()) {
      toast.error('Enter a group name');
      return;
    }
    const grpPayload = {
      id: crypto.randomUUID(),
      org_id: session!.orgId,
      workplace_id: null,
      name: groupName.trim(),
      color: '#004aad',
      member_ids: groupMembers,
      updated_at: new Date().toISOString(),
    };
    await db.groups.put(grpPayload);
    void enqueueOp('group.upsert', {
      id: grpPayload.id,
      org_id: grpPayload.org_id,
      workplace_id: grpPayload.workplace_id,
      name: grpPayload.name,
      color: grpPayload.color,
      updated_at: grpPayload.updated_at,
    });
    setGroupOpen(false);
    setGroupName('');
    setGroupMembers([]);
    toast.success('Group created');
  };

  return (
    <div>
      <AppHeader
        title="Teams"
        subtitle={`${members.length} members · ${groups.length} groups`}
        rightSlot={
          isSupervisor ? (
            <Button
              size="sm"
              onClick={() => (tab === 'members' ? setAddOpen(true) : setGroupOpen(true))}
            >
              <Plus className="h-4 w-4" />
              {tab === 'members' ? 'Member' : 'Group'}
            </Button>
          ) : null
        }
      />

      <div className="space-y-4 p-4">
        <SegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { value: 'members', label: 'Members' },
            { value: 'groups', label: 'Groups' },
          ]}
        />

        <div className="relative">
          <Search className="absolute left-4 top-4 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or phone..."
            className="h-12 pl-10 text-sm"
          />
        </div>

        {tab === 'members' ? (
          <div className="space-y-2.5">
            {members.map((m) => {
              const memberWps = wpLinks
                .filter((l) => l.user_id === m.id)
                .map((l) => workplaces.find((w) => w.id === l.workplace_id))
                .filter(Boolean);
              const openAtt = attendance.find((a) => a.user_id === m.id && !a.check_out_at);
              const ringCls = openAtt
                ? openAtt.late_minutes > 0
                  ? 'ring-2 ring-amber-500 ring-offset-2 ring-offset-background'
                  : 'ring-2 ring-emerald-500 ring-offset-2 ring-offset-background'
                : 'ring-2 ring-slate-300 dark:ring-slate-700 ring-offset-2 ring-offset-background';

              return (
                <Card key={m.id} className="overflow-hidden">
                  <CardContent className="flex items-center justify-between gap-3 p-4">
                    <Link
                      href={`/teams/view?id=${m.id}`}
                      className="flex min-w-0 flex-1 items-center gap-3"
                    >
                      <PersonAvatar
                        name={m.full_name}
                        gender={m.gender}
                        className={`h-11 w-11 ${ringCls}`}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-bold">{m.full_name}</p>
                          {openAtt ? (
                            <Badge variant={openAtt.late_minutes > 0 ? 'warning' : 'success'}>
                              {openAtt.late_minutes > 0 ? `Late ${openAtt.late_minutes}m` : 'On shift'}
                            </Badge>
                          ) : null}
                        </div>
                        <p className="text-xs text-muted-foreground tabular-nums">{m.phone_e164}</p>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {memberWps.map((w) => (
                            <span
                              key={w!.id}
                              className="rounded-md bg-primary-soft px-1.5 py-0.5 text-[10px] font-bold text-primary"
                            >
                              {w!.name}
                            </span>
                          ))}
                        </div>
                      </div>
                    </Link>

                    <div className="flex shrink-0 items-center gap-1">
                      <a
                        href={`tel:${m.phone_e164}`}
                        className="flex h-9 w-9 items-center justify-center rounded-xl bg-muted text-foreground hover:bg-primary-soft hover:text-primary"
                        aria-label={`Call ${m.full_name}`}
                      >
                        <Phone className="h-4 w-4" />
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          playAlertSound('urgent');
                          toast.warning(`Urgent alert sent to ${m.full_name}`);
                        }}
                        className="flex h-9 w-9 items-center justify-center rounded-xl bg-muted text-foreground hover:bg-amber-500/15 hover:text-amber-600 cursor-pointer"
                        aria-label={`Alert ${m.full_name}`}
                      >
                        <Bell className="h-4 w-4" />
                      </button>
                      <Link
                        href={`/teams/view?id=${m.id}`}
                        className="flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        ) : (
          <div className="space-y-2.5">
            {groups.map((g) => (
              <Link key={g.id} href={`/teams/group?id=${g.id}`} className="block">
                <Card className="active:scale-[0.99] transition-transform">
                  <CardContent className="flex items-center justify-between p-4">
                    <div className="flex items-center gap-3">
                      <div
                        className="flex h-11 w-11 items-center justify-center rounded-2xl text-white font-bold"
                        style={{ backgroundColor: g.color || '#004aad' }}
                      >
                        <Users className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-sm font-bold">{g.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {g.member_ids?.length ?? 0} members
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="soft">Group</Badge>
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Add Member Sheet */}
      <Drawer open={addOpen} onOpenChange={setAddOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle className="flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-primary" />
              Add Team Member
            </DrawerTitle>
            <DrawerDescription>
              Creates their account, generates a 4-digit PIN, and lets you share it immediately.
            </DrawerDescription>
          </DrawerHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Full Name</Label>
              <Input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Jordan Taylor"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Avatar / Gender</Label>
              <SegmentedControl
                value={gender}
                onChange={(v) => setGender(v as 'male' | 'female')}
                options={[
                  { value: 'male', label: 'Male' },
                  { value: 'female', label: 'Female' },
                ]}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Phone Number</Label>
              <PhoneField value={phone} onChange={setPhone} />
            </div>

            <div className="space-y-1.5">
              <Label>Email (optional, for payslips)</Label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="jordan@example.com"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Assigned Workplaces</Label>
              <MultiSelectField
                values={wpIds}
                onChange={setWpIds}
                options={workplaces.map((w) => ({ value: w.id, label: w.name, sublabel: w.address ?? undefined }))}
                placeholder="Select workplaces..."
                title="Assign Workplaces"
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

          <DrawerFooter>
            <Button size="lg" className="w-full" disabled={saving} onClick={handleCreateMember}>
              {saving ? 'Creating...' : 'Create Member & Generate PIN'}
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      {/* Add Group Sheet */}
      <Drawer open={groupOpen} onOpenChange={setGroupOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Create Group</DrawerTitle>
            <DrawerDescription>Group members for quick roster &amp; alert targeting.</DrawerDescription>
          </DrawerHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Group Name</Label>
              <Input
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="e.g. Night Shift — Site A"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Members</Label>
              <MultiSelectField
                values={groupMembers}
                onChange={setGroupMembers}
                searchable
                searchPlaceholder="Search team by name or mobile..."
                title="Select Team Members"
                options={members.map((m) => ({
                  value: m.id,
                  label: m.full_name,
                  sublabel: m.phone_e164,
                  avatarText: m.full_name
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .slice(0, 2),
                }))}
                placeholder="Select members..."
              />
            </div>
          </div>

          <DrawerFooter>
            <Button size="lg" className="w-full" onClick={handleCreateGroup}>
              Save Group
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      <ShareLoginDrawer open={shareOpen} onOpenChange={setShareOpen} data={shareData} />
    </div>
  );
}
