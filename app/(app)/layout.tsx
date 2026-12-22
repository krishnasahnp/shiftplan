'use client';
import * as React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/db/dexie';
import { seedDemoDatabaseIfEmpty } from '@/lib/db/seed-demo';
import { useClientSession } from '@/lib/auth/use-session';
import { syncAll, pullDeltas } from '@/lib/sync/engine';
import { isSupabaseConfigured, supabaseBrowser } from '@/lib/supabase/client';
import { registerWebPush } from '@/lib/push/client';
import { playAlertSound } from '@/lib/sound';
import { toast } from 'sonner';
import { BottomNav } from '@/components/app/BottomNav';
import { OfflineBanner } from '@/components/app/OfflineBanner';
import { InstallPrompt } from '@/components/app/InstallPrompt';
import { NotificationPrompt } from '@/components/app/NotificationPrompt';
import { AppSidebar } from '@/components/app/AppSidebar';
import { CommandSearch } from '@/components/app/CommandSearch';
import { ImpersonationBanner } from '@/components/app/ImpersonationBanner';
import { LoadingSkeleton } from '@/components/app/LoadingSkeleton';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { session, loading } = useClientSession();
  const router = useRouter();
  const pathname = usePathname();

  const notifications = useLiveQuery(() => db.notifications.toArray(), []) ?? [];
  const unreadCount = notifications.filter((n) => !n.read_at).length;
  const prevUnreadRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    if (prevUnreadRef.current !== null && unreadCount > prevUnreadRef.current) {
      const latest = notifications
        .filter((n) => !n.read_at)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
      if (latest) {
        playAlertSound(latest.priority === 'urgent' ? 'urgent' : 'normal');
        if (latest.priority === 'urgent') {
          toast.error(latest.title, { description: latest.body });
        } else {
          toast.info(latest.title, { description: latest.body });
        }
        if (
          typeof window !== 'undefined' &&
          'Notification' in window &&
          Notification.permission === 'granted' &&
          'serviceWorker' in navigator
        ) {
          void navigator.serviceWorker.ready.then((reg) =>
            reg.showNotification(latest.title, {
              body: latest.body,
              icon: '/icons/icon-192.png',
              badge: '/icons/badge-72.png',
              tag: latest.id,
              data: { url: latest.deep_link ?? '/notifications' },
              requireInteraction: latest.priority === 'urgent',
              ...({ image: '/icons/notif-banner.png' } as Record<string, unknown>),
            }),
          );
        }
      }
    }
    prevUnreadRef.current = unreadCount;
  }, [unreadCount, notifications]);

  React.useEffect(() => {
    if (!loading && !session) {
      router.replace('/login');
    } else if (session) {
      void seedDemoDatabaseIfEmpty(session.orgId);
      if (session.mustChangePin && !pathname.startsWith('/more/profile/change-pin')) {
        router.replace('/more/profile/change-pin?forced=1');
      }
    }
  }, [loading, session, pathname, router]);

  React.useEffect(() => {
    if (!session) return;
    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      void registerWebPush();
    }
    const onOnline = () => void syncAll();
    const onVis = () => {
      if (document.visibilityState === 'visible') void syncAll();
    };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVis);
    void syncAll();

    // Instant cross-device sync: 6s foreground poll + Supabase Realtime listener
    const interval = setInterval(() => {
      if (navigator.onLine && document.visibilityState === 'visible') {
        void syncAll();
      }
    }, 6000);

    let channel: ReturnType<ReturnType<typeof supabaseBrowser>['channel']> | null = null;
    if (isSupabaseConfigured()) {
      try {
        const sb = supabaseBrowser();
        channel = sb
          .channel('shiftplan-org-sync')
          .on('postgres_changes', { event: '*', schema: 'public' }, () => {
            void pullDeltas();
          })
          .subscribe();
      } catch {
        // ignore realtime fallback
      }
    }

    return () => {
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVis);
      clearInterval(interval);
      if (channel) void channel.unsubscribe();
    };
  }, [session]);

  if (loading || !session) {
    return (
      <div className="flex-1 overflow-y-auto bg-background">
        <LoadingSkeleton />
      </div>
    );
  }

  const hideNav =
    pathname.startsWith('/checkin') ||
    pathname.startsWith('/notifications') ||
    pathname.startsWith('/more/profile/change-pin');

  return (
    <div className="relative flex flex-1 min-h-0 w-full overflow-hidden bg-background">
      <AppSidebar role={session.role} fullName={session.fullName} unreadCount={unreadCount} />
      <div className="relative flex flex-1 flex-col min-w-0 overflow-hidden">
        <ImpersonationBanner />
        <InstallPrompt triggerOnMount />
        <NotificationPrompt />
        <OfflineBanner />
        <main className={`flex-1 overflow-y-auto no-scrollbar ${hideNav ? '' : 'pb-20 md:pb-6'}`}>
          {children}
        </main>
        {!hideNav ? <BottomNav role={session.role} unreadCount={unreadCount} /> : null}
        <CommandSearch role={session.role} />
      </div>
    </div>
  );
}
