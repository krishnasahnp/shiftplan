'use client';
import Link from 'next/link';
import { ArrowLeft, Bell, Search } from 'lucide-react';
import { SyncChip } from './SyncChip';
import { openCommandSearch } from './CommandSearch';
import { cn } from '@/lib/utils';

interface AppHeaderProps {
  title: string;
  subtitle?: string;
  backHref?: string;
  onBack?: () => void;
  unreadCount?: number;
  rightSlot?: React.ReactNode;
  className?: string;
}

export function AppHeader({
  title,
  subtitle,
  backHref,
  onBack,
  unreadCount = 0,
  rightSlot,
  className,
}: AppHeaderProps) {
  return (
    <header
      className={cn(
        'sticky top-0 z-30 border-b border-border/60 bg-background/95 dark:bg-black px-4 pb-3 pt-3 backdrop-blur-xl safe-top',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {backHref ? (
            <Link
              href={backHref}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-muted text-foreground active:scale-95"
              aria-label="Go back"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
          ) : onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-muted text-foreground active:scale-95 cursor-pointer"
              aria-label="Go back"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          ) : null}
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold tracking-tight">{title}</h1>
            {subtitle ? (
              <p className="truncate text-xs font-medium text-muted-foreground">{subtitle}</p>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {rightSlot}
          <button
            type="button"
            onClick={openCommandSearch}
            aria-label="Search (Cmd+K)"
            className="flex h-10 items-center gap-1.5 rounded-2xl bg-muted px-2.5 text-muted-foreground transition hover:text-foreground active:scale-95 cursor-pointer"
          >
            <Search className="h-4 w-4" />
            <span className="hidden md:inline text-xs font-semibold">Search</span>
            <kbd className="hidden lg:inline rounded border border-border bg-background px-1 py-0.5 text-[10px] font-bold">
              ⌘K
            </kbd>
          </button>
          <SyncChip />
          <Link
            href="/notifications"
            className="relative flex h-10 w-10 items-center justify-center rounded-2xl bg-muted text-foreground active:scale-95"
            aria-label="Notifications"
          >
            <Bell className="h-5 w-5" />
            {unreadCount > 0 ? (
              <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white tabular-nums">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            ) : null}
          </Link>
        </div>
      </div>
    </header>
  );
}
