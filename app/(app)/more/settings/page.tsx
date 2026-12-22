'use client';
import * as React from 'react';
import { useTheme } from 'next-themes';
import { useLiveQuery } from 'dexie-react-hooks';
import { useRouter } from 'next/navigation';
import { Bell, RefreshCw, ShieldCheck, Trash2, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '@/lib/db/dexie';
import { syncAll } from '@/lib/sync/engine';
import { registerWebPush } from '@/lib/push/client';
import { getDeviceTimezone } from '@/lib/time';
import { useClientSession } from '@/lib/auth/use-session';
import { useUiStore } from '@/lib/stores/ui-store';
import { AppHeader } from '@/components/app/AppHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { SegmentedControl, SwitchRow } from '@/components/forms/SegmentedControl';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';

export default function SettingsPage() {
  const router = useRouter();
  const { session } = useClientSession();
  const isOnline = useUiStore((s) => s.isOnline);
  const { theme = 'system', setTheme } = useTheme();
  const [lateAlerts, setLateAlerts] = React.useState(true);
  const [emailCopies, setEmailCopies] = React.useState(false);
  const [wipeOpen, setWipeOpen] = React.useState(false);
  const [wiping, setWiping] = React.useState(false);

  const isSupervisor = session?.role === 'supervisor';

  const pendingOps = useLiveQuery(() => db.outbox.count(), []) ?? 0;

  const enablePush = async () => {
    const res = await registerWebPush();
    if (res.ok) {
      toast.success(
        res.token
          ? 'Push notifications enabled & device registered'
          : 'Push notifications enabled',
      );
    } else if (res.reason === 'insecure-context') {
      toast.error('Push notifications require HTTPS');
    } else if (res.reason === 'unsupported') {
      toast.error('Push notifications are not supported in this browser');
    } else {
      toast.error('Permission denied — enable notifications in device settings');
    }
  };

  const handleWipeAllData = async () => {
    if (!isSupervisor || wiping || !session) return;
    setWiping(true);
    try {
      if (isOnline) {
        await fetch('/api/admin/wipe', { method: 'POST' }).catch(() => {});
      }
      // Wipe all workspaces, teams, groups, notifications, transactions, shifts, attendance, reports
      await Promise.all([
        ...db.tables.filter((t) => t.name !== 'profiles').map((t) => t.clear()),
        db.profiles.where('id').notEqual(session.userId).delete(),
      ]);
      localStorage.setItem('shiftplan_wiped', '1');
      if (typeof caches !== 'undefined') {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      toast.success('All data wiped — only your supervisor profile & login remain');
      setWipeOpen(false);
      router.replace('/dashboard');
    } catch {
      toast.error('Failed to wipe all data');
    } finally {
      setWiping(false);
    }
  };

  return (
    <div>
      <AppHeader title="Settings" backHref="/more" />

      <div className="space-y-4 p-4">
        <Card>
          <CardContent className="p-4 space-y-2.5">
            <Label>Appearance</Label>
            <SegmentedControl
              value={theme}
              onChange={setTheme}
              options={[
                { value: 'system', label: 'System' },
                { value: 'light', label: 'Light' },
                { value: 'dark', label: 'Dark' },
              ]}
            />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 space-y-3">
            <Label>Notifications</Label>
            <Button variant="soft" className="w-full" onClick={enablePush}>
              <Bell className="h-4 w-4" />
              Enable Push Notifications
            </Button>
            <SwitchRow
              label="Late arrival alerts"
              description="Notify 5 min after missed shift start"
              checked={lateAlerts}
              onCheckedChange={setLateAlerts}
            />
            <SwitchRow
              label="Email copies"
              description="Receive urgent notices via SMTP email"
              checked={emailCopies}
              onCheckedChange={setEmailCopies}
            />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-bold">Offline Sync &amp; Timezone</p>
                <p className="text-xs text-muted-foreground">
                  Detected: {getDeviceTimezone()} · {pendingOps} pending ops
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={!isOnline}
                onClick={() => {
                  if (!isOnline) {
                    toast.warning('No internet connection — refresh disabled');
                    return;
                  }
                  void syncAll().then(() => toast.success('Database synced'));
                }}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {isOnline ? 'Sync Now' : 'Offline'}
              </Button>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <ShieldCheck className="h-4 w-4 text-primary" />
              <span>
                {isOnline
                  ? 'IndexedDB offline cache active'
                  : 'Offline mode — refresh disabled until internet returns'}
              </span>
            </div>
          </CardContent>
        </Card>

        {isSupervisor ? (
          <Card className="border-danger/40">
            <CardContent className="p-4 space-y-3">
              <div className="flex items-center gap-2 text-danger">
                <AlertTriangle className="h-4 w-4" />
                <Label className="text-danger">Supervisor Danger Zone</Label>
              </div>
              <p className="text-xs text-muted-foreground">
                Permanently delete all shifts, attendance logs, tasks, workplaces, notifications, reports, and local offline cache.
              </p>
              <Button
                variant="destructive"
                className="w-full"
                onClick={() => setWipeOpen(true)}
              >
                <Trash2 className="h-4 w-4" />
                Delete All Existing Data
              </Button>
            </CardContent>
          </Card>
        ) : null}
      </div>

      <Drawer open={wipeOpen} onOpenChange={setWipeOpen}>
        <DrawerContent className="h-auto max-h-[55dvh]">
          <DrawerHeader>
            <DrawerTitle className="text-danger">Delete All Existing Data?</DrawerTitle>
            <DrawerDescription>
              This will completely wipe all workplaces, teams, groups, shifts, attendance records, tasks, notifications, transactions, and reports — keeping only your supervisor login details and profile.
            </DrawerDescription>
          </DrawerHeader>
          <DrawerFooter>
            <div className="grid grid-cols-2 gap-2.5">
              <Button variant="outline" onClick={() => setWipeOpen(false)} disabled={wiping}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={() => void handleWipeAllData()}
                disabled={wiping}
              >
                {wiping ? 'Wiping...' : 'Confirm Wipe'}
              </Button>
            </div>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
