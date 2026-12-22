import 'server-only';
import type { UserRole } from '@/lib/types';

export interface DemoUserRecord {
  id: string;
  orgId: string;
  role: UserRole;
  fullName: string;
  phone: string;
  pin: string;
  mustChangePin: boolean;
}

const g = globalThis as unknown as {
  __shiftplanDemoUsers?: Map<string, DemoUserRecord>;
};

function getStore(): Map<string, DemoUserRecord> {
  if (!g.__shiftplanDemoUsers) {
    g.__shiftplanDemoUsers = new Map();
  }
  return g.__shiftplanDemoUsers;
}

export function upsertDemoUser(user: DemoUserRecord) {
  getStore().set(user.phone, user);
}

export function findDemoUserByPhone(phone: string): DemoUserRecord | undefined {
  return getStore().get(phone);
}

export function updateDemoUserPin(userId: string, newPin: string): boolean {
  for (const [k, v] of getStore().entries()) {
    if (v.id === userId) {
      getStore().set(k, { ...v, pin: newPin, mustChangePin: false });
      return true;
    }
  }
  return false;
}
