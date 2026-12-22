'use client';
import * as React from 'react';
import { useTheme } from 'next-themes';
import { useLiveQuery } from 'dexie-react-hooks';
import { Bell, RefreshCw, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '@/lib/db/dexie';
import { syncAll } from '@/lib/sync/engine';
import { registerWebPush } from '@/lib/push/client';
import { getDeviceTimezone } from '@/lib/time';
import { AppHeader } from '@/components/app/AppHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { SegmentedControl, SwitchRow } from '@/components/forms/SegmentedControl';

export default function SettingsPage() {
  const { theme = 'system', setTheme } = useTheme();
  const [lateAlerts, setLateAlerts] = React.useState(true);
  const [emailCopies, setEmailCopies] = React.useState(false);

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
                onClick={() => {
                  void syncAll().then(() => toast.success('Database synced'));
                }}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Sync Now
              </Button>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <ShieldCheck className="h-4 w-4 text-primary" />
              <span>IndexedDB offline cache active</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
