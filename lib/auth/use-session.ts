'use client';
import * as React from 'react';
import type { UserRole } from '@/lib/types';

export interface ClientSession {
  userId: string;
  orgId: string;
  role: UserRole;
  fullName: string;
  phone: string;
  mustChangePin: boolean;
}

const subscribe = (cb: () => void) => {
  window.addEventListener('storage', cb);
  return () => window.removeEventListener('storage', cb);
};

let cachedRaw: string | null = null;
let cachedParsed: ClientSession | null = null;

function getSnapshot(): ClientSession | null {
  try {
    const raw = localStorage.getItem('shiftpilot_session');
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cachedParsed = raw ? (JSON.parse(raw) as ClientSession) : null;
    }
    return cachedParsed;
  } catch {
    return null;
  }
}

export function useClientSession() {
  const session = React.useSyncExternalStore(subscribe, getSnapshot, () => undefined);
  return { session: session ?? null, loading: session === undefined };
}
