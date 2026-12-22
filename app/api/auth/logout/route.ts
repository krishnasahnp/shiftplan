import { NextResponse } from 'next/server';
import { isAdminConfigured } from '@/lib/supabase/admin';
import { supabaseServer } from '@/lib/supabase/server';

export const runtime = 'nodejs';

export async function POST() {
  if (isAdminConfigured()) {
    try {
      const sb = await supabaseServer();
      await sb.auth.signOut();
    } catch {
      // Ignore if session already expired
    }
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.delete('shiftpilot_demo_session');
  return res;
}
