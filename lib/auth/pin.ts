import 'server-only';
import { hash, verify } from '@node-rs/argon2';
import { parsePhoneNumberFromString } from 'libphonenumber-js';

const PEPPER = process.env.PIN_PEPPER || 'dev-shiftpilot-pepper-change-in-prod';
const ARGON_OPTS = {
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

const WEAK_PINS = new Set([
  '1234',
  '4321',
  '0123',
  '9876',
  '2580',
  '1212',
  '6969',
  '0000',
  '1111',
  '2222',
  '3333',
  '4444',
  '5555',
  '6666',
  '7777',
  '8888',
  '9999',
]);

export function isWeakPin(pin: string): boolean {
  return !/^\d{4}$/.test(pin) || /^(\d)\1{3}$/.test(pin) || WEAK_PINS.has(pin);
}

export function generateRandomPin(): string {
  for (let i = 0; i < 50; i++) {
    const candidate = String(Math.floor(1000 + Math.random() * 9000));
    if (!isWeakPin(candidate)) return candidate;
  }
  return '4829';
}

export async function hashPin(pin: string): Promise<string> {
  return hash(`${PEPPER}${pin}`, ARGON_OPTS);
}

export async function verifyPin(pin: string, storedHash: string): Promise<boolean> {
  try {
    return await verify(storedHash, `${PEPPER}${pin}`);
  } catch {
    return false;
  }
}

// Precomputed dummy hash for timing parity when phone is unknown
let dummyHashPromise: Promise<string> | null = null;
export async function dummyVerifyPin(pin: string): Promise<void> {
  if (!dummyHashPromise) {
    dummyHashPromise = hashPin('9472');
  }
  const h = await dummyHashPromise;
  await verifyPin(pin, h);
}

export function normalisePhoneE164(phone: string): string | null {
  const parsed = parsePhoneNumberFromString(phone, 'GB');
  if (parsed && parsed.isValid()) return parsed.number;
  if (/^\+\d{8,15}$/.test(phone.trim())) return phone.trim();
  return null;
}

export function syntheticEmail(e164: string): string {
  const digits = e164.replace(/\D/g, '');
  const domain = process.env.SYNTHETIC_EMAIL_DOMAIN || 'users.shiftpilot.app';
  return `${digits}@${domain}`;
}
