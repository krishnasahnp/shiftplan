import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getServerSession } from '@/lib/auth/session';
import { isAdminConfigured, supabaseAdmin } from '@/lib/supabase/admin';

export const runtime = 'nodejs';

const RegisterSchema = z.object({
  token: z.string().min(10),
  platform: z.enum(['android', 'ios', 'desktop']).default('android'),
});

export async function POST(req: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json();
  const parsed = RegisterSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid push token' }, { status: 400 });
  }

  if (isAdminConfigured() && !session.isDemo) {
    const admin = supabaseAdmin();
    await admin.from('push_tokens').upsert(
      {
        user_id: session.userId,
        token: parsed.data.token,
        platform: parsed.data.platform,
        last_seen_at: new Date().toISOString(),
      },
      { onConflict: 'token' },
    );
  }

  return NextResponse.json({ ok: true });
}
