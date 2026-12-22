'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  Building2,
  CalendarDays,
  CheckCircle2,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  MapPin,
  PoundSterling,
  Search,
  Settings,
  User,
  Users,
  Wallet,
} from 'lucide-react';
import { openCommandSearch } from './CommandSearch';
import { cn } from '@/lib/utils';
import type { UserRole } from '@/lib/types';

interface AppSidebarProps {
  role: UserRole;
  fullName: string;
  unreadCount?: number;
}

export function AppSidebar({ role, fullName, unreadCount = 0 }: AppSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const isSupervisor = role === 'supervisor';
  const isMember = role === 'team_member';

  const groups = [
    {
      title: 'Operations',
      items: [
        { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { href: '/roster', label: 'Roster & Kanban', icon: CalendarDays },
        ...(isMember ? [{ href: '/checkin', label: 'Check In', icon: MapPin }] : []),
        { href: '/notifications', label: 'Alerts', icon: Bell, badge: unreadCount },
      ],
    },
    ...(!isMember
      ? [
          {
            title: 'Management',
            items: [
              { href: '/teams', label: 'Teams & Groups', icon: Users },
              { href: '/more/workplaces', label: 'Workplaces', icon: Building2 },
              { href: '/more/review', label: 'Review Queue', icon: CheckCircle2 },
            ],
          },
        ]
      : []),
    {
      title: 'Finance & Reports',
      items: [
        { href: '/more/finance', label: 'Finance', icon: Wallet },
        ...(isSupervisor ? [{ href: '/more/payroll', label: 'Payroll', icon: PoundSterling }] : []),
        { href: '/more/reports', label: 'Reports', icon: FileSpreadsheet },
      ],
    },
    {
      title: 'Account',
      items: [
        { href: '/more/profile', label: 'Profile', icon: User },
        { href: '/more/settings', label: 'Settings', icon: Settings },
      ],
    },
  ];

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    localStorage.removeItem('shiftpilot_session');
    router.replace('/login');
  };

  return (
    <aside className="hidden md:flex md:w-64 lg:w-72 shrink-0 flex-col border-r border-border/80 bg-card/95 dark:bg-black select-none">
      {/* Brand Header */}
      <div className="flex items-center gap-3 border-b border-border/70 px-4 py-3.5">
        <img src="/icon.svg" alt="ShiftPlan" className="h-9 w-9 rounded-xl shadow-xs" />
        <div className="min-w-0">
          <p className="truncate text-base font-extrabold tracking-tight">ShiftPlan</p>
          <p className="truncate text-[10px] font-medium text-muted-foreground">
            Product by Inflancer
          </p>
        </div>
      </div>

      {/* Cmd+K Search Trigger */}
      <div className="px-3 pt-3 pb-1">
        <button
          type="button"
          onClick={openCommandSearch}
          className="flex w-full items-center justify-between rounded-xl border border-border bg-muted/50 px-3 py-2 text-xs font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Search className="h-3.5 w-3.5" />
            <span>Quick search...</span>
          </span>
          <kbd className="rounded-md border border-border bg-background px-1.5 py-0.5 text-[10px] font-bold">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-3 no-scrollbar">
        {groups.map((group) => (
          <div key={group.title} className="space-y-1">
            <p className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              {group.title}
            </p>
            {group.items.map((item) => {
              const active =
                pathname === item.href ||
                (item.href !== '/dashboard' && pathname.startsWith(item.href));
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'flex items-center justify-between rounded-xl px-2.5 py-2 text-sm font-semibold transition-colors',
                    active
                      ? 'text-primary'
                      : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                  )}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className="h-4 w-4 shrink-0" strokeWidth={active ? 2.3 : 1.8} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {'badge' in item && item.badge && item.badge > 0 ? (
                    <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white tabular-nums">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {/* User & Logout Footer */}
      <div className="border-t border-border/70 p-3">
        <div className="flex items-center justify-between gap-2 rounded-xl bg-muted/50 px-3 py-2">
          <div className="min-w-0">
            <p className="truncate text-xs font-bold">{fullName}</p>
            <p className="truncate text-[10px] text-muted-foreground capitalize">
              {role.replace('_', ' ')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleLogout()}
            title="Sign out"
            aria-label="Sign out"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-danger cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
