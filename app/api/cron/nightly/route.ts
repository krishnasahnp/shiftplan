import { NextResponse } from 'next/server';
import { isAdminConfigured, supabaseAdmin } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(req: Request) {
  const authHeader = req.headers.get('authorization');
  const expected = process.env.CRON_SECRET;
  if (expected && authHeader !== `Bearer ${expected}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let generatedShifts = 0;
  if (isAdminConfigured()) {
    const admin = supabaseAdmin();
    const today = new Date().toISOString().slice(0, 10);
    const future = new Date(Date.now() + 21 * 86400 * 1000).toISOString().slice(0, 10);
    const { data } = await admin.rpc('generate_shifts', { p_from: today, p_to: future });
    generatedShifts = typeof data === 'number' ? data : 0;
  }

  return NextResponse.json({ ok: true, generatedShifts, ranAt: new Date().toISOString() });
}
