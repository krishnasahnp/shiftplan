'use client';
import * as React from 'react';
import { BellRing, CheckCircle2, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { registerWebPush } from '@/lib/push/client';

const SNOOZE_KEY = 'shiftplan_notif_prompt_snooze';

export function NotificationPrompt() {
  const [open, setOpen] = React.useState(false);
  const [requesting, setRequesting] = React.useState(false);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!window.isSecureContext || !('Notification' in window)) return;

    if (Notification.permission === 'granted') {
      // Silently capture/refresh device FCM token immediately on open
      void registerWebPush();
      return;
    }

    if (Notification.permission !== 'default') return;

    const snoozedUntil = Number(localStorage.getItem(SNOOZE_KEY) || '0');
    if (snoozedUntil > Date.now()) return;

    // On iOS Safari, Web Push only works when installed to Home Screen
    const ua = window.navigator.userAgent;
    const isIos =
      /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      // @ts-expect-error Safari standalone property
      Boolean(window.navigator.standalone);
    if (isIos && !isStandalone) return;

    const t = setTimeout(() => setOpen(true), 900);
    return () => clearTimeout(t);
  }, []);

  const handleAllow = async () => {
    setRequesting(true);
    try {
      const res = await registerWebPush();
      if (res.ok) {
        toast.success(
          res.token
            ? 'Notifications enabled — device ready for alerts'
            : 'Notifications enabled',
        );
        setOpen(false);
      } else {
        localStorage.setItem(SNOOZE_KEY, String(Date.now() + 24 * 60 * 60 * 1000));
        setOpen(false);
      }
    } finally {
      setRequesting(false);
    }
  };

  const handleLater = () => {
    localStorage.setItem(SNOOZE_KEY, String(Date.now() + 24 * 60 * 60 * 1000));
    setOpen(false);
  };

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerContent className="!h-[42dvh] !max-h-[46dvh]">
        <DrawerHeader>
          <div className="mb-2 flex items-center gap-3">
            <motion.div
              animate={{ rotate: [0, -10, 10, -6, 6, 0] }}
              transition={{ repeat: Infinity, repeatDelay: 2.5, duration: 0.7 }}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#004aad] to-sky-500 text-white shadow-lg shadow-primary/25"
            >
              <BellRing className="h-6 w-6" />
            </motion.div>
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary">
                <Sparkles className="h-3 w-3" />
                Live Shift Alerts
              </span>
              <DrawerTitle className="mt-0.5">Never miss a shift</DrawerTitle>
            </div>
          </div>
          <DrawerDescription>
            Turn on push notifications for instant duty roster updates, clock-in reminders, and supervisor alerts.
          </DrawerDescription>
        </DrawerHeader>

        <div className="flex items-center gap-2 rounded-2xl bg-muted/60 px-3.5 py-2.5 text-xs font-medium text-muted-foreground">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
          <span>Works on lock screen even when ShiftPlan is closed.</span>
        </div>

        <DrawerFooter>
          <div className="grid grid-cols-2 gap-2.5">
            <Button variant="outline" onClick={handleLater} disabled={requesting}>
              Not now
            </Button>
            <Button onClick={() => void handleAllow()} disabled={requesting}>
              {requesting ? 'Enabling...' : 'Allow Alerts'}
            </Button>
          </div>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
