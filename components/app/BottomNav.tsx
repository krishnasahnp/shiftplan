'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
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
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 mx-auto max-w-[480px] px-3 pb-3 safe-bottom"
    >
      <div className="pointer-events-auto relative flex items-center justify-around rounded-[26px] border border-border/80 bg-card/90 px-1.5 py-1.5 shadow-[0_10px_30px_-8px_rgba(15,23,42,0.18)] backdrop-blur-xl">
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
                className="relative -mt-6 flex flex-col items-center justify-center px-2"
              >
                <div
                  className={cn(
                    'flex h-14 w-14 items-center justify-center rounded-full border-4 border-background shadow-lg transition-transform active:scale-95',
                    active
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-primary text-primary-foreground',
                  )}
                >
                  <Icon className="h-6 w-6" strokeWidth={2.2} />
                </div>
                <span className="mt-0.5 text-[10px] font-bold text-primary">
                  {tab.label}
                </span>
              </Link>
            );
          }

          return (
            <Link
              key={tab.href}
              href={tab.href}
              className="relative flex flex-1 flex-col items-center justify-center py-1.5"
            >
              {active && (
                <motion.div
                  layoutId="bottom-nav-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-x-1 inset-y-0.5 rounded-2xl bg-primary-soft"
                />
              )}
              <div className="relative z-10 flex items-center justify-center">
                <Icon
                  className={cn(
                    'h-5 w-5 transition-colors',
                    active ? 'text-primary' : 'text-muted-foreground',
                  )}
                  strokeWidth={active ? 2.2 : 1.75}
                />
                {tab.badge && tab.badge > 0 ? (
                  <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white tabular-nums">
                    {tab.badge > 99 ? '99+' : tab.badge}
                  </span>
                ) : null}
              </div>
              <span
                className={cn(
                  'relative z-10 mt-0.5 text-[10px] font-bold tracking-tight transition-colors',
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
