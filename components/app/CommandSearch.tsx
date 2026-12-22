'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useTheme } from 'next-themes';
import { useLiveQuery } from 'dexie-react-hooks';
import { Command } from 'cmdk';
import {
  Bell,
  Building2,
  CalendarDays,
  CheckCircle2,
  FileSpreadsheet,
  LayoutDashboard,
  MapPin,
  Moon,
  PoundSterling,
  RefreshCw,
  Search,
  Settings,
  Sun,
  User,
  Users,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { db } from '@/lib/db/dexie';
import { syncAll } from '@/lib/sync/engine';
import type { UserRole } from '@/lib/types';

interface CommandSearchProps {
  role?: UserRole;
}

export function openCommandSearch() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('sp-open-search'));
  }
}

export function CommandSearch({ role = 'supervisor' }: CommandSearchProps) {
  const [open, setOpen] = React.useState(false);
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();

  const profiles = useLiveQuery(() => db.profiles.toArray(), []) ?? [];
  const workplaces = useLiveQuery(() => db.workplaces.toArray(), []) ?? [];

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    const onOpenEvent = () => setOpen(true);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('sp-open-search', onOpenEvent);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('sp-open-search', onOpenEvent);
    };
  }, []);

  if (!open) return null;

  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  const isSupervisor = role === 'supervisor';
  const isMember = role === 'team_member';

  const pages = [
    { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
    { label: 'Roster & Tasks Kanban', href: '/roster', icon: CalendarDays },
    ...(isMember ? [{ label: 'Check In / Clock Out', href: '/checkin', icon: MapPin }] : []),
    ...(!isMember ? [{ label: 'Teams & Groups', href: '/teams', icon: Users }] : []),
    ...(!isMember ? [{ label: 'Workplaces & Geofences', href: '/more/workplaces', icon: Building2 }] : []),
    ...(!isMember ? [{ label: 'Review Queue', href: '/more/review', icon: CheckCircle2 }] : []),
    { label: 'Finance Dashboard', href: '/more/finance', icon: Wallet },
    ...(isSupervisor ? [{ label: 'Payroll Run', href: '/more/payroll', icon: PoundSterling }] : []),
    { label: 'Reports & Exports', href: '/more/reports', icon: FileSpreadsheet },
    { label: 'Notifications & Alerts', href: '/notifications', icon: Bell },
    { label: 'Profile', href: '/more/profile', icon: User },
    { label: 'Settings', href: '/more/settings', icon: Settings },
  ];

  return (
    <div
      className="fixed inset-0 z-[90] flex items-start justify-center bg-black/55 px-4 pt-[12vh] backdrop-blur-xs"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-border bg-card text-foreground shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <Command label="Global Search">
          <div className="flex items-center gap-2.5 border-b border-border px-3.5 py-3">
            <Search className="h-4 w-4 text-muted-foreground shrink-0" />
            <Command.Input
              autoFocus
              placeholder="Search pages, team members, workplaces..."
              className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
            <kbd className="rounded-md border border-border bg-muted px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground">
              ESC
            </kbd>
          </div>

          <Command.List className="max-h-[52vh] overflow-y-auto p-2 no-scrollbar">
            <Command.Empty className="py-8 text-center text-xs text-muted-foreground">
              No matching pages, staff, or workplaces.
            </Command.Empty>

            <Command.Group heading="Pages" className="px-1 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              {pages.map((p) => {
                const Icon = p.icon;
                return (
                  <Command.Item
                    key={p.href}
                    value={`${p.label} ${p.href}`}
                    onSelect={() => go(p.href)}
                    className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-foreground aria-selected:bg-primary-soft aria-selected:text-primary"
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{p.label}</span>
                  </Command.Item>
                );
              })}
            </Command.Group>

            {workplaces.length > 0 && !isMember ? (
              <Command.Group heading="Workplaces" className="mt-1 px-1 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                {workplaces.map((w) => (
                  <Command.Item
                    key={w.id}
                    value={`${w.name} ${w.address}`}
                    onSelect={() => go(`/more/workplaces/view?id=${w.id}`)}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-medium text-foreground aria-selected:bg-primary-soft aria-selected:text-primary"
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Building2 className="h-4 w-4 shrink-0" />
                      <span className="truncate">{w.name}</span>
                    </span>
                    <span className="truncate text-[11px] text-muted-foreground max-w-[140px]">
                      {w.address}
                    </span>
                  </Command.Item>
                ))}
              </Command.Group>
            ) : null}

            {profiles.length > 0 && !isMember ? (
              <Command.Group heading="Team Members" className="mt-1 px-1 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                {profiles.map((m) => (
                  <Command.Item
                    key={m.id}
                    value={`${m.full_name} ${m.phone_e164} ${m.role}`}
                    onSelect={() => go(`/teams/view?id=${m.id}`)}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-medium text-foreground aria-selected:bg-primary-soft aria-selected:text-primary"
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <User className="h-4 w-4 shrink-0" />
                      <span className="truncate">{m.full_name}</span>
                    </span>
                    <span className="text-[11px] text-muted-foreground capitalize">
                      {m.role.replace('_', ' ')}
                    </span>
                  </Command.Item>
                ))}
              </Command.Group>
            ) : null}

            <Command.Group heading="Quick Actions" className="mt-1 px-1 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              <Command.Item
                value="Toggle Light Dark Theme"
                onSelect={() => {
                  setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
                  setOpen(false);
                }}
                className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-foreground aria-selected:bg-primary-soft aria-selected:text-primary"
              >
                {resolvedTheme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                <span>Switch to {resolvedTheme === 'dark' ? 'Light' : 'Dark'} Mode</span>
              </Command.Item>
              <Command.Item
                value="Sync Database Now"
                onSelect={() => {
                  setOpen(false);
                  void syncAll().then(() => toast.success('Database synced'));
                }}
                className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-foreground aria-selected:bg-primary-soft aria-selected:text-primary"
              >
                <RefreshCw className="h-4 w-4" />
                <span>Sync Offline Database Now</span>
              </Command.Item>
            </Command.Group>
          </Command.List>
        </Command>
      </div>
    </div>
  );
}
