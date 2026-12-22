'use client';
import { Check, Clock, RefreshCw, AlertTriangle, WifiOff } from 'lucide-react';
import { useUiStore } from '@/lib/stores/ui-store';
import { cn } from '@/lib/utils';

export function SyncChip({ onClick }: { onClick?: () => void }) {
  const { syncStatus, pendingCount, isOnline } = useUiStore();

  const status = !isOnline ? 'offline' : syncStatus;

  const config = {
    synced: {
      icon: Check,
      label: 'Synced',
      cls: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400',
    },
    syncing: {
      icon: RefreshCw,
      label: 'Syncing',
      cls: 'bg-primary-soft text-primary',
    },
    pending: {
      icon: Clock,
      label: `${pendingCount} pending`,
      cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
    },
    error: {
      icon: AlertTriangle,
      label: 'Sync error',
      cls: 'bg-red-500/15 text-red-700 dark:text-red-400',
    },
    offline: {
      icon: WifiOff,
      label: 'Offline',
      cls: 'bg-muted text-muted-foreground',
    },
  }[status];

  const Icon = config.icon;

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer',
        config.cls,
      )}
      aria-label={`Sync status: ${config.label}`}
    >
      <Icon className={cn('h-3 w-3', status === 'syncing' && 'animate-spin')} />
      <span>{config.label}</span>
    </button>
  );
}
