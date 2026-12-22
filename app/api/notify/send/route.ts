import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getServerSession } from '@/lib/auth/session';
import { isAdminConfigured, supabaseAdmin } from '@/lib/supabase/admin';
import { sendPushMulticast } from '@/lib/push/server';

export const runtime = 'nodejs';

const NotifySchema = z.object({
  title: z.string().min(1).max(80),
  body: z.string().min(1).max(500),
  priority: z.enum(['normal', 'urgent']).default('normal'),
  audience: z.enum([
    'user',
    'group',
    'workplace',
    'all_workplaces',
    'supervisors',
    'workplace_managers',
  ]),
  audienceRef: z.string().nullable().optional(),
  deepLink: z.string().optional(),
  sendEmail: z.boolean().default(false),
  scheduledAt: z.string().nullable().optional(),
});

export async function POST(req: Request) {
  const session = await getServerSession();
  if (!session || session.role === 'team_member') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const body = await req.json();
  const parsed = NotifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid notification payload' }, { status: 400 });
  }

  const d = parsed.data;
  if (
    session.role === 'workplace_manager' &&
    (d.audience === 'all_workplaces' || d.audience === 'workplace_managers')
  ) {
    return NextResponse.json(
      { error: 'Managers cannot broadcast to all workplaces' },
      { status: 403 },
    );
  }

  const isImmediate = !d.scheduledAt || new Date(d.scheduledAt).getTime() <= Date.now();
  const nowIso = new Date().toISOString();

  if (isAdminConfigured() && !session.isDemo) {
    const admin = supabaseAdmin();
    const { data: notif, error } = await admin
      .from('notifications')
      .insert({
        org_id: session.orgId,
        sender_id: session.userId,
        title: d.title,
        body: d.body,
        priority: d.priority,
        audience: d.audience,
        audience_ref: d.audienceRef ?? null,
        deep_link: d.deepLink ?? '/notifications',
        send_email: d.sendEmail,
        scheduled_at: d.scheduledAt ?? null,
        status: isImmediate ? 'sent' : 'scheduled',
        sent_at: isImmediate ? nowIso : null,
      })
      .select('id, status')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    if (isImmediate) {
      const { data: tokens } = await admin.from('push_tokens').select('token');
      if (tokens?.length) {
        await sendPushMulticast(
          tokens.map((t) => t.token),
          {
            id: notif.id,
            title: d.title,
            body: d.body,
            url: d.deepLink ?? '/notifications',
            priority: d.priority,
          },
        );
      }
    }

    return NextResponse.json(notif, { status: 201 });
  }

  return NextResponse.json(
    {
      id: crypto.randomUUID(),
      status: isImmediate ? 'sent' : 'scheduled',
      sent_at: isImmediate ? nowIso : null,
      demoMode: true,
    },
    { status: 201 },
  );
}
