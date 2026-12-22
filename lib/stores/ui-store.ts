'use client';
import { create } from 'zustand';

export type SyncStatus = 'synced' | 'syncing' | 'pending' | 'error' | 'offline';

interface SheetPayload {
  id: string;
  props?: Record<string, unknown>;
}

interface UiState {
  isOnline: boolean;
  syncStatus: SyncStatus;
  pendingCount: number;
  lastSyncedAt: string | null;
  activeSheet: SheetPayload | null;
  installSnoozedUntil: number | null;
  appLocked: boolean;
  setOnline: (online: boolean) => void;
  setSyncStatus: (status: SyncStatus, pendingCount?: number) => void;
  setLastSyncedAt: (iso: string) => void;
  openSheet: (id: string, props?: Record<string, unknown>) => void;
  closeSheet: () => void;
  snoozeInstall: () => void;
  setAppLocked: (locked: boolean) => void;
}

export const useUiStore = create<UiState>((set) => ({
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  syncStatus: 'synced',
  pendingCount: 0,
  lastSyncedAt: null,
  activeSheet: null,
  installSnoozedUntil: null,
  appLocked: false,
  setOnline: (isOnline) =>
    set((s) => ({
      isOnline,
      syncStatus: !isOnline ? 'offline' : s.pendingCount > 0 ? 'pending' : 'synced',
    })),
  setSyncStatus: (syncStatus, pendingCount) =>
    set((s) => ({
      syncStatus,
      pendingCount: pendingCount ?? s.pendingCount,
    })),
  setLastSyncedAt: (lastSyncedAt) => set({ lastSyncedAt }),
  openSheet: (id, props) => set({ activeSheet: { id, props } }),
  closeSheet: () => set({ activeSheet: null }),
  snoozeInstall: () =>
    set({ installSnoozedUntil: Date.now() + 3 * 24 * 60 * 60 * 1000 }),
  setAppLocked: (appLocked) => set({ appLocked }),
}));
