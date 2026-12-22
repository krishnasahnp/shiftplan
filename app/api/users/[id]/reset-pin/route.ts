import { NextResponse } from 'next/server';
import { isAdminConfigured, supabaseAdmin } from '@/lib/supabase/admin';
import { getServerSession } from '@/lib/auth/session';
import { generateRandomPin, hashPin } from '@/lib/auth/pin';

export const runtime = 'nodejs';

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getServerSession();
  if (!session || session.role !== 'supervisor') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id } = await context.params;
  const pinPlain = generateRandomPin();

  if (isAdminConfigured() && !session.isDemo) {
    const admin = supabaseAdmin();
    const pinHash = await hashPin(pinPlain);
    await admin
      .from('pin_credentials')
      .update({
        pin_hash: pinHash,
        failed_attempts: 0,
        locked_until: null,
        lock_count: 0,
        changed_at: new Date().toISOString(),
      })
      .eq('user_id', id);
    await admin.from('profiles').update({ must_change_pin: true }).eq('id', id);
    await admin.from('audit_log').insert({
      org_id: session.orgId,
      actor_id: session.userId,
      action: 'pin.reset',
      entity: 'profiles',
      entity_id: id,
    });
  }

  return NextResponse.json({ userId: id, pinPlain });
}
