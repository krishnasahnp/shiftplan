import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getServerSession } from '@/lib/auth/session';
import { isAdminConfigured, supabaseAdmin } from '@/lib/supabase/admin';

export const runtime = 'nodejs';

const CheckOutSchema = z.object({
  attendanceId: z.string(),
  method: z.enum(['geofence', 'photo', 'manual']),
  lat: z.number().optional(),
  lng: z.number().optional(),
  accuracyM: z.number().optional(),
  deviceAt: z.string(),
  offlineCaptured: z.boolean().default(false),
});

export async function POST(req: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json();
  const parsed = CheckOutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid check-out payload' }, { status: 400 });
  }

  const d = parsed.data;
  const nowIso = new Date().toISOString();

  if (isAdminConfigured() && !session.isDemo) {
    const admin = supabaseAdmin();
    const { data, error } = await admin
      .from('attendance')
      .update({
        check_out_at: d.offlineCaptured ? d.deviceAt : nowIso,
        check_out_device_at: d.deviceAt,
        check_out_received_at: nowIso,
        check_out_method: d.method,
        check_out_accuracy_m: d.accuracyM ?? null,
        status: d.method === 'photo' ? 'flagged' : 'closed',
      })
      .eq('id', d.attendanceId)
      .eq('user_id', session.userId)
      .select('id, check_out_at, worked_minutes, status')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json(data);
  }

  return NextResponse.json({
    id: d.attendanceId,
    check_out_at: d.offlineCaptured ? d.deviceAt : nowIso,
    status: 'closed',
    demoMode: true,
  });
}
