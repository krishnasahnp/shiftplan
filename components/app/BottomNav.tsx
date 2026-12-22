'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  CalendarDays,
  Bell,
  MoreHorizontal,
  Home,
  MapPin,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { UserRole } from '@/lib/types';

interface BottomNavProps {
  role: UserRole;
  unreadCount?: number;
}

export function BottomNav({ role, unreadCount = 0 }: BottomNavProps) {
  const pathname = usePathname();
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const onResize = () => {
      setKeyboardOpen(vv.height < window.innerHeight * 0.78);
    };
    vv.addEventListener('resize', onResize);
    return () => vv.removeEventListener('resize', onResize);
  }, []);

  if (keyboardOpen) return null;

  const isMember = role === 'team_member';

  const tabs = isMember
    ? [
        { href: '/dashboard', label: 'Home', icon: Home },
        { href: '/roster', label: 'Roster', icon: CalendarDays },
        { href: '/checkin', label: 'Check in', icon: MapPin, raised: true },
        { href: '/notifications', label: 'Alerts', icon: Bell, badge: unreadCount },
        { href: '/more', label: 'More', icon: MoreHorizontal },
      ]
    : [
        { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { href: '/teams', label: 'Teams', icon: Users },
        { href: '/roster', label: 'Roster', icon: CalendarDays },
        { href: '/notifications', label: 'Alerts', icon: Bell, badge: unreadCount },
        { href: '/more', label: 'More', icon: MoreHorizontal },
      ];

  return (
    <nav
      aria-label="Primary navigation"
      className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-[480px] border-t border-border/80 bg-card/95 backdrop-blur-xl dark:bg-black/95 md:hidden safe-bottom"
    >
      <div className="relative flex w-full items-center justify-around px-1 py-0.5">
        {tabs.map((tab) => {
          const active =
            pathname === tab.href ||
            (tab.href !== '/dashboard' && pathname.startsWith(tab.href));
          const Icon = tab.icon;

          if ('raised' in tab && tab.raised) {
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className="relative -mt-4 flex flex-col items-center justify-center px-2"
              >
                <div
                  className={cn(
                    'flex h-11 w-11 items-center justify-center rounded-full border-2 shadow-md transition-transform active:scale-95',
                    active
                      ? 'border-primary bg-background text-primary'
                      : 'border-border bg-card text-muted-foreground',
                  )}
                >
                  <Icon className="h-5 w-5" strokeWidth={active ? 2.35 : 1.85} />
                </div>
                <span
                  className={cn(
                    'mt-0.5 text-[10px] font-bold',
                    active ? 'text-primary' : 'text-muted-foreground',
                  )}
                >
                  {tab.label}
                </span>
              </Link>
            );
          }

          return (
            <Link
              key={tab.href}
              href={tab.href}
              className="relative flex flex-1 flex-col items-center justify-center py-1 active:scale-95 transition-transform"
            >
              <div className="relative flex items-center justify-center">
                <Icon
                  className={cn(
                    'h-5 w-5 transition-colors',
                    active ? 'text-primary' : 'text-muted-foreground',
                  )}
                  strokeWidth={active ? 2.35 : 1.75}
                />
                {tab.badge && tab.badge > 0 ? (
                  <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white tabular-nums">
                    {tab.badge > 9 ? '99+' : tab.badge}
                  </span>
                ) : null}
              </div>
              <span
                className={cn(
                  'mt-0.5 text-[10px] font-bold tracking-tight transition-colors',
                  active ? 'text-primary' : 'text-muted-foreground',
                )}
              >
                {tab.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
