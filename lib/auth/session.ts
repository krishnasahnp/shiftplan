import 'server-only';
import { cookies } from 'next/headers';
import { isAdminConfigured, supabaseAdmin } from '@/lib/supabase/admin';
import { supabaseServer } from '@/lib/supabase/server';
import type { UserRole } from '@/lib/types';

export interface ServerSession {
  userId: string;
  orgId: string;
  role: UserRole;
  fullName: string;
  isDemo: boolean;
}

export async function getServerSession(): Promise<ServerSession | null> {
  if (isAdminConfigured()) {
    try {
      const sb = await supabaseServer();
      const { data } = await sb.auth.getClaims();
      const sub = data?.claims?.sub as string | undefined;
      if (sub) {
        const admin = supabaseAdmin();
        const { data: profile } = await admin
          .from('profiles')
          .select('id, org_id, role, full_name, is_active')
          .eq('id', sub)
          .maybeSingle();
        if (profile && profile.is_active) {
          return {
            userId: profile.id,
            orgId: profile.org_id,
            role: profile.role as UserRole,
            fullName: profile.full_name,
            isDemo: false,
          };
        }
      }
    } catch {
      // Fall through to demo cookie check
    }
  }

  const cookieStore = await cookies();
  const demo = cookieStore.get('shiftpilot_demo_session')?.value;
  if (!demo) return null;
  try {
    const parsed = JSON.parse(demo) as ServerSession;
    return { ...parsed, isDemo: true };
  } catch {
    return null;
  }
}
