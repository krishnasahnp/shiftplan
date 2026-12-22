import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getServerSession } from '@/lib/auth/session';
import { isAdminConfigured, supabaseAdmin } from '@/lib/supabase/admin';
import { haversineDistanceM, isWithinGeofence } from '@/lib/geo';

export const runtime = 'nodejs';

const CheckInSchema = z.object({
  clientId: z.string().uuid(),
  workplaceId: z.string().uuid(),
  method: z.enum(['geofence', 'photo', 'manual']),
  lat: z.number().optional(),
  lng: z.number().optional(),
  accuracyM: z.number().optional(),
  deviceAt: z.string(),
  photoPath: z.string().optional(),
  offlineCaptured: z.boolean().default(false),
});

export async function POST(req: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json();
  const parsed = CheckInSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid check-in payload' }, { status: 400 });
  }

  const d = parsed.data;
  const nowIso = new Date().toISOString();

  if (isAdminConfigured() && !session.isDemo) {
    const admin = supabaseAdmin();
    const { data: wp } = await admin
      .from('workplaces')
      .select('id, lat, lng, geofence_radius_m')
      .eq('id', d.workplaceId)
      .maybeSingle();

    if (!wp) {
      return NextResponse.json({ error: 'Workplace not found' }, { status: 404 });
    }

    const distanceM =
      d.lat !== undefined && d.lng !== undefined
        ? haversineDistanceM(d.lat, d.lng, wp.lat, wp.lng)
        : null;
    const within =
      distanceM !== null
        ? isWithinGeofence(distanceM, wp.geofence_radius_m, d.accuracyM ?? 0)
        : false;

    const status = d.method === 'photo' || !within ? 'flagged' : 'open';
    const flagReason =
      d.method === 'photo'
        ? `Photo check-in${distanceM !== null ? ` (${distanceM}m from site)` : ''}`
        : !within
          ? `Outside geofence (${distanceM ?? '?'}m)`
          : null;

    const checkInAt = d.offlineCaptured ? d.deviceAt : nowIso;

    const { data: inserted, error } = await admin
      .from('attendance')
      .upsert(
        {
          client_id: d.clientId,
          org_id: session.orgId,
          workplace_id: d.workplaceId,
          user_id: session.userId,
          check_in_at: checkInAt,
          check_in_device_at: d.deviceAt,
          check_in_method: d.method,
          check_in_accuracy_m: d.accuracyM ?? null,
          check_in_distance_m: distanceM,
          check_in_photo_path: d.photoPath ?? null,
          offline_captured: d.offlineCaptured,
          status,
          flag_reason: flagReason,
        },
        { onConflict: 'client_id', ignoreDuplicates: true },
      )
      .select('id, status, check_in_at, check_in_distance_m, flag_reason')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json(inserted, { status: 201 });
  }

  return NextResponse.json(
    {
      id: crypto.randomUUID(),
      client_id: d.clientId,
      check_in_at: d.offlineCaptured ? d.deviceAt : nowIso,
      status: d.method === 'photo' ? 'flagged' : 'open',
      demoMode: true,
    },
    { status: 201 },
  );
}
