'use client';
import * as React from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Bell,
  AlertOctagon,
  Clock,
  CheckCheck,
  Send,
  Plus,
} from 'lucide-react';
import { toast } from 'sonner';
import { playAlertSound } from '@/lib/sound';
import { db } from '@/lib/db/dexie';
import { useClientSession } from '@/lib/auth/use-session';
import { enqueueOp } from '@/lib/sync/engine';
import { AppHeader } from '@/components/app/AppHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { SegmentedControl, SwitchRow } from '@/components/forms/SegmentedControl';
import { SelectField } from '@/components/forms/SelectField';
import { DateField } from '@/components/forms/DateField';
import { TimeField } from '@/components/forms/TimeField';
import { EmptyState } from '@/components/app/EmptyState';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerFooter,
} from '@/components/ui/drawer';
import type { AudienceType } from '@/lib/types';

export default function NotificationsPage() {
  const { session } = useClientSession();
  const [filter, setFilter] = React.useState('all');
  const [composeOpen, setComposeOpen] = React.useState(false);

  // Compose state
  const [audience, setAudience] = React.useState<AudienceType>('workplace');
  const [audienceRef, setAudienceRef] = React.useState('');
  const [title, setTitle] = React.useState('');
  const [body, setBody] = React.useState('');
  const [urgent, setUrgent] = React.useState(false);
  const [sendEmail, setSendEmail] = React.useState(false);
  const [scheduled, setScheduled] = React.useState(false);
  const [schedDate, setSchedDate] = React.useState<Date>(new Date());
  const [schedTime, setSchedTime] = React.useState('09:00');
  const [sending, setSending] = React.useState(false);

  const notifications = useLiveQuery(() => db.notifications.toArray(), []) ?? [];
  const workplaces = useLiveQuery(() => db.workplaces.toArray(), []) ?? [];
  const profiles = useLiveQuery(() => db.profiles.toArray(), []) ?? [];
  const groups = useLiveQuery(() => db.groups.toArray(), []) ?? [];

  React.useEffect(() => {
    if (!audienceRef && workplaces.length > 0) {
      setAudienceRef(workplaces[0].id);
    }
  }, [workplaces, audienceRef]);

  if (!session) return null;

  const canCompose = session.role !== 'team_member';

  const filtered = notifications
    .slice()
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .filter((n) => {
      if (filter === 'urgent') return n.priority === 'urgent';
      if (filter === 'unread') return !n.read_at;
      if (filter === 'sent') return n.sender_id === session.userId;
      return true;
    });

  const markRead = async (id: string) => {
    const nowIso = new Date().toISOString();
    await db.notifications.update(id, { read_at: nowIso });
    await enqueueOp('notification.read', { notificationId: id });
  };

  const acknowledge = async (id: string) => {
    const nowIso = new Date().toISOString();
    await db.notifications.update(id, { read_at: nowIso, acknowledged_at: nowIso });
    await enqueueOp('notification.ack', { notificationId: id });
    toast.success('Acknowledged');
  };

  const handleSend = async () => {
    if (!title.trim() || !body.trim()) {
      toast.error('Please enter a title and message');
      return;
    }
    setSending(true);
    try {
      const scheduledAt = scheduled
        ? `${schedDate.toISOString().slice(0, 10)}T${schedTime}:00.000Z`
        : null;

      const res = await fetch('/api/notify/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          body: body.trim(),
          priority: urgent ? 'urgent' : 'normal',
          audience,
          audienceRef: audienceRef || null,
          sendEmail,
          scheduledAt,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Could not send notification');
        return;
      }

      const nowIso = new Date().toISOString();
      await db.notifications.put({
        id: data.id ?? crypto.randomUUID(),
        org_id: session.orgId,
        sender_id: session.userId,
        kind: 'message',
        title: title.trim(),
        body: body.trim(),
        priority: urgent ? 'urgent' : 'normal',
        audience,
        audience_ref: audienceRef || null,
        deep_link: '/notifications',
        send_email: sendEmail,
        scheduled_at: scheduledAt,
        status: scheduled ? 'scheduled' : 'sent',
        sent_at: scheduled ? null : nowIso,
        created_at: nowIso,
        read_at: nowIso,
        acknowledged_at: null,
      });

      setComposeOpen(false);
      setTitle('');
      setBody('');
      setUrgent(false);
      setScheduled(false);
      playAlertSound(urgent ? 'urgent' : 'success');
      toast.success(scheduled ? 'Notification scheduled' : 'Notification sent');
    } finally {
      setSending(false);
    }
  };

  const unreadList = notifications.filter((n) => !n.read_at);

  const markAllRead = async () => {
    const nowIso = new Date().toISOString();
    for (const n of unreadList) {
      await db.notifications.update(n.id, { read_at: nowIso });
      await enqueueOp('notification.read', { notificationId: n.id });
    }
    toast.success('All notifications marked as read');
  };

  return (
    <div className="flex min-h-full flex-col">
      <AppHeader
        title="Notifications"
        subtitle={`${unreadList.length} unread`}
        backHref="/dashboard"
        unreadCount={unreadList.length}
      />

      <div className="flex-1 space-y-4 p-4 pb-6">
        <SegmentedControl
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'All' },
            { value: 'urgent', label: 'Urgent' },
            { value: 'unread', label: 'Unread' },
            ...(canCompose ? [{ value: 'sent', label: 'Sent' }] : []),
          ]}
        />

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Bell className="h-6 w-6" />}
            title="No notifications"
            description="Shift reminders, late alerts, and team messages will appear here."
          />
        ) : (
          <div className="space-y-2.5">
            {filtered.map((n) => {
              const isUrgent = n.priority === 'urgent';
              const isUnread = !n.read_at;
              return (
                <Card
                  key={n.id}
                  onClick={() => void markRead(n.id)}
                  className={`cursor-pointer overflow-hidden transition-colors ${
                    isUrgent ? 'border-l-4 border-l-danger' : ''
                  } ${isUnread ? 'bg-primary-soft/25' : ''}`}
                >
                  <CardContent className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {isUrgent ? (
                          <AlertOctagon className="h-4 w-4 text-danger shrink-0" />
                        ) : (
                          <Bell className="h-4 w-4 text-primary shrink-0" />
                        )}
                        <p className="truncate text-sm font-bold">{n.title}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {n.status === 'scheduled' ? (
                          <Badge variant="warning">
                            <Clock className="h-3 w-3" /> Scheduled
                          </Badge>
                        ) : null}
                        {isUnread ? <span className="h-2.5 w-2.5 rounded-full bg-primary" /> : null}
                      </div>
                    </div>

                    <p className="text-xs leading-relaxed text-muted-foreground">{n.body}</p>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                        {new Date(n.created_at).toLocaleString('en-GB', {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })}
                      </span>

                      {isUrgent && !n.acknowledged_at ? (
                        <Button
                          size="sm"
                          variant="soft"
                          onClick={(e) => {
                            e.stopPropagation();
                            void acknowledge(n.id);
                          }}
                          className="h-8 px-3 text-xs"
                        >
                          <CheckCheck className="h-3.5 w-3.5" />
                          Acknowledge
                        </Button>
                      ) : n.acknowledged_at ? (
                        <Badge variant="success">Acknowledged</Badge>
                      ) : null}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Sticky Bottom Action Bar */}
      <div className="sticky bottom-0 z-30 border-t border-border/70 bg-card/95 px-4 py-3 backdrop-blur-xl safe-bottom">
        <div className="flex items-center gap-2.5">
          {unreadList.length > 0 ? (
            <Button
              variant="outline"
              size="lg"
              className={canCompose ? 'shrink-0' : 'w-full'}
              onClick={() => void markAllRead()}
            >
              <CheckCheck className="h-4 w-4" />
              Mark all read
            </Button>
          ) : null}
          {canCompose ? (
            <Button
              size="lg"
              className="flex-1"
              onClick={() => setComposeOpen(true)}
            >
              <Plus className="h-5 w-5" />
              Compose Notice
            </Button>
          ) : unreadList.length === 0 ? (
            <Button
              variant="soft"
              size="lg"
              className="w-full"
              onClick={() => setFilter('all')}
            >
              <Bell className="h-4 w-4" />
              All Caught Up
            </Button>
          ) : null}
        </div>
      </div>

      {/* Compose Notification Sheet */}
      <Drawer open={composeOpen} onOpenChange={setComposeOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Compose Notification</DrawerTitle>
            <DrawerDescription>
              Sends an instant push notification, in-app alert, and optional email.
            </DrawerDescription>
          </DrawerHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Audience</Label>
              <SelectField
                value={audience}
                onChange={(v) => setAudience(v as AudienceType)}
                options={[
                  { value: 'workplace', label: 'Workplace Team' },
                  { value: 'group', label: 'Specific Group' },
                  { value: 'user', label: 'Individual Person' },
                  { value: 'supervisors', label: 'Supervisors' },
                  ...(session.role === 'supervisor'
                    ? [{ value: 'all_workplaces', label: 'All Workplaces' }]
                    : []),
                ]}
              />
            </div>

            {audience === 'workplace' && workplaces.length > 0 ? (
              <SelectField
                value={audienceRef}
                onChange={setAudienceRef}
                options={workplaces.map((w) => ({ value: w.id, label: w.name }))}
                title="Select Workplace"
              />
            ) : null}

            {audience === 'group' && groups.length > 0 ? (
              <SelectField
                value={audienceRef}
                onChange={setAudienceRef}
                options={groups.map((g) => ({ value: g.id, label: g.name }))}
                title="Select Group"
              />
            ) : null}

            {audience === 'user' && profiles.length > 0 ? (
              <SelectField
                value={audienceRef}
                onChange={setAudienceRef}
                searchable
                searchPlaceholder="Search person by name or mobile..."
                options={profiles.map((p) => ({
                  value: p.id,
                  label: p.full_name,
                  sublabel: p.phone_e164,
                  avatarText: p.full_name
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .slice(0, 2),
                }))}
                title="Select Person"
              />
            ) : null}

            <div className="flex flex-wrap gap-1.5">
              {[
                { t: 'Shift change', b: 'Please check your updated shift times in the Roster tab.' },
                { t: 'Urgent: call me', b: 'Please call your supervisor as soon as possible.' },
                { t: 'Reminder: PPE required', b: 'Ensure full PPE is worn on site today.' },
              ].map((preset) => (
                <button
                  key={preset.t}
                  type="button"
                  onClick={() => {
                    setTitle(preset.t);
                    setBody(preset.b);
                  }}
                  className="rounded-xl bg-primary-soft px-2.5 py-1 text-xs font-bold text-primary cursor-pointer"
                >
                  {preset.t}
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              <Label>Title</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={80}
                placeholder="e.g. Fire drill at 14:00"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Message</Label>
              <Textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                maxLength={500}
                placeholder="Write your notice..."
              />
            </div>

            <SwitchRow
              label="Urgent priority"
              description="Pinned with red indicator & requires acknowledgement"
              checked={urgent}
              onCheckedChange={setUrgent}
            />

            <SwitchRow
              label="Also send email"
              description="Delivers via SMTP to recipients with an email address"
              checked={sendEmail}
              onCheckedChange={setSendEmail}
            />

            <SwitchRow
              label="Schedule for later"
              description="Times in Europe/London"
              checked={scheduled}
              onCheckedChange={setScheduled}
            />

            {scheduled ? (
              <div className="grid grid-cols-2 gap-3">
                <DateField value={schedDate} onChange={setSchedDate} />
                <TimeField value={schedTime} onChange={setSchedTime} />
              </div>
            ) : null}
          </div>

          <DrawerFooter>
            <Button size="lg" className="w-full" disabled={sending} onClick={handleSend}>
              <Send className="h-4 w-4" />
              {sending ? 'Sending...' : scheduled ? 'Schedule Notification' : 'Send Now'}
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
