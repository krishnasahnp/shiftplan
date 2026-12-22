import { NextResponse } from 'next/server';
import { isAdminConfigured, supabaseAdmin } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(req: Request) {
  const authHeader = req.headers.get('authorization');
  const expected = process.env.CRON_SECRET;
  if (expected && authHeader !== `Bearer ${expected}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let processedNotifications = 0;

  if (isAdminConfigured()) {
    const admin = supabaseAdmin();
    const { data: due } = await admin
      .from('notifications')
      .select('id, title, body, priority, audience, audience_ref')
      .eq('status', 'scheduled')
      .lte('scheduled_at', new Date().toISOString())
      .limit(50);

    if (due?.length) {
      const ids = due.map((n) => n.id);
      await admin
        .from('notifications')
        .update({ status: 'sent', sent_at: new Date().toISOString() })
        .in('id', ids);
      processedNotifications = ids.length;
    }
  }

  return NextResponse.json({
    ok: true,
    processedNotifications,
    tickAt: new Date().toISOString(),
  });
}

export const GET = POST;
