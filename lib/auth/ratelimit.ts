import 'server-only';
import { isAdminConfigured, supabaseAdmin } from '@/lib/supabase/admin';

const memoryAttempts = new Map<string, { count: number; resetAt: number }>();

export async function checkRateLimit(key: string, maxRequests: number, windowMs: number): Promise<boolean> {
  const now = Date.now();
  const entry = memoryAttempts.get(key);
  if (!entry || entry.resetAt < now) {
    memoryAttempts.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) return false;
  entry.count += 1;
  return true;
}

export async function assertLoginRateLimit(ip: string, phoneE164: string): Promise<{ allowed: boolean; retryAfterSec?: number }> {
  if (isAdminConfigured()) {
    try {
      const admin = supabaseAdmin();
      const tenMinAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
      const [{ count: ipCount }, { count: phoneCount }] = await Promise.all([
        admin
          .from('login_attempts')
          .select('*', { count: 'exact', head: true })
          .eq('ip', ip)
          .gte('created_at', tenMinAgo),
        admin
          .from('login_attempts')
          .select('*', { count: 'exact', head: true })
          .eq('phone_e164', phoneE164)
          .gte('created_at', tenMinAgo),
      ]);
      if ((ipCount ?? 0) >= 20 || (phoneCount ?? 0) >= 10) {
        return { allowed: false, retryAfterSec: 600 };
      }
      return { allowed: true };
    } catch {
      // Fallback to in-memory limiter if DB unreachable
    }
  }

  const okIp = await checkRateLimit(`ip:${ip}`, 20, 10 * 60 * 1000);
  const okPhone = await checkRateLimit(`phone:${phoneE164}`, 10, 10 * 60 * 1000);
  if (!okIp || !okPhone) return { allowed: false, retryAfterSec: 600 };
  return { allowed: true };
}

export function clientIp(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return req.headers.get('x-real-ip') || '127.0.0.1';
}
