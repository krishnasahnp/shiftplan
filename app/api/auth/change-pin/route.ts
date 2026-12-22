import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isAdminConfigured, supabaseAdmin } from '@/lib/supabase/admin';
import { getServerSession } from '@/lib/auth/session';
import { hashPin, isWeakPin, verifyPin } from '@/lib/auth/pin';

export const runtime = 'nodejs';

const ChangePinSchema = z.object({
  currentPin: z.string().regex(/^\d{4}$/),
  newPin: z.string().regex(/^\d{4}$/),
});

export async function POST(req: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json();
  const parsed = ChangePinSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'PINs must be 4 digits.' }, { status: 400 });
  }

  const { currentPin, newPin } = parsed.data;
  if (currentPin === newPin) {
    return NextResponse.json({ error: 'New PIN must be different from current PIN.' }, { status: 400 });
  }
  if (isWeakPin(newPin)) {
    return NextResponse.json({ error: 'Please choose a less predictable PIN.' }, { status: 400 });
  }

  if (isAdminConfigured() && !session.isDemo) {
    const admin = supabaseAdmin();
    const { data: cred } = await admin
      .from('pin_credentials')
      .select('pin_hash')
      .eq('user_id', session.userId)
      .maybeSingle();

    if (!cred || !(await verifyPin(currentPin, cred.pin_hash))) {
      return NextResponse.json({ error: 'Current PIN is incorrect.' }, { status: 401 });
    }

    const nextHash = await hashPin(newPin);
    await admin
      .from('pin_credentials')
      .update({ pin_hash: nextHash, changed_at: new Date().toISOString() })
      .eq('user_id', session.userId);
    await admin.from('profiles').update({ must_change_pin: false }).eq('id', session.userId);
    await admin.from('audit_log').insert({
      org_id: session.orgId,
      actor_id: session.userId,
      action: 'pin.changed',
      entity: 'profiles',
      entity_id: session.userId,
    });
  }

  return NextResponse.json({ ok: true });
}
