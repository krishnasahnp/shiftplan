import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isAdminConfigured, supabaseAdmin } from '@/lib/supabase/admin';
import { getServerSession } from '@/lib/auth/session';
import {
  generateRandomPin,
  hashPin,
  isWeakPin,
  normalisePhoneE164,
  syntheticEmail,
} from '@/lib/auth/pin';

export const runtime = 'nodejs';

const CreateUserSchema = z.object({
  fullName: z.string().min(2),
  phone: z.string().min(6),
  email: z.string().email().optional().or(z.literal('')),
  role: z.enum(['workplace_manager', 'team_member']),
  pin: z.string().regex(/^\d{4}$/).optional(),
  workplaceIds: z.array(z.string()).default([]),
  hoursPerDay: z.number().min(0).max(24).optional(),
  hoursPerWeek: z.number().min(0).max(168).optional(),
  payRate: z.number().min(0).optional(),
  billingRates: z.array(z.object({ workplaceId: z.string(), hourlyRate: z.number().min(0) })).optional(),
});

export async function POST(req: Request) {
  const session = await getServerSession();
  if (!session || session.role === 'team_member') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const body = await req.json();
  const parsed = CreateUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid user details', issues: parsed.error.issues }, { status: 400 });
  }

  const d = parsed.data;
  if (session.role === 'workplace_manager' && d.role !== 'team_member') {
    return NextResponse.json({ error: 'Managers can only add team members' }, { status: 403 });
  }

  const safePayRate = session.role === 'supervisor' ? d.payRate : undefined;
  const safeBillingRates = session.role === 'supervisor' ? d.billingRates : undefined;
  const e164 = normalisePhoneE164(d.phone);
  if (!e164) {
    return NextResponse.json({ error: 'Invalid phone number' }, { status: 400 });
  }

  const pinPlain = d.pin ?? generateRandomPin();
  if (isWeakPin(pinPlain)) {
    return NextResponse.json({ error: 'Chosen PIN is too weak' }, { status: 400 });
  }

  if (isAdminConfigured() && !session.isDemo) {
    const admin = supabaseAdmin();
    const email = syntheticEmail(e164);
    const { data: created, error: authErr } = await admin.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: { full_name: d.fullName },
    });
    if (authErr || !created.user) {
      return NextResponse.json({ error: authErr?.message || 'Failed to create auth user' }, { status: 400 });
    }

    const userId = created.user.id;
    try {
      const pinHash = await hashPin(pinPlain);
      const { error: profErr } = await admin.from('profiles').insert({
        id: userId,
        org_id: session.orgId,
        role: d.role,
        full_name: d.fullName,
        phone_e164: e164,
        email: d.email || null,
        must_change_pin: true,
      });
      if (profErr) throw profErr;

      await admin.from('pin_credentials').insert({ user_id: userId, pin_hash: pinHash });

      if (d.role === 'team_member') {
        await admin.from('member_details').insert({
          user_id: userId,
          org_id: session.orgId,
          hours_per_day: d.hoursPerDay ?? 8,
          hours_per_week: d.hoursPerWeek ?? 40,
        });
        if (d.workplaceIds.length) {
          await admin.from('workplace_members').insert(
            d.workplaceIds.map((wid) => ({ workplace_id: wid, user_id: userId })),
          );
        }
        if (typeof safePayRate === 'number') {
          await admin.from('member_pay_rates').insert({
            org_id: session.orgId,
            user_id: userId,
            hourly_rate: safePayRate,
            effective_from: new Date().toISOString().slice(0, 10),
            created_by: session.userId,
          });
        }
        if (safeBillingRates?.length) {
          await admin.from('billing_rates').insert(
            safeBillingRates.map((b) => ({
              org_id: session.orgId,
              workplace_id: b.workplaceId,
              user_id: userId,
              hourly_rate: b.hourlyRate,
              effective_from: new Date().toISOString().slice(0, 10),
              created_by: session.userId,
            })),
          );
        }
      } else if (d.workplaceIds.length) {
        await admin.from('workplace_managers').insert(
          d.workplaceIds.map((wid) => ({ workplace_id: wid, user_id: userId })),
        );
      }

      return NextResponse.json({ userId, phoneE164: e164, pinPlain }, { status: 201 });
    } catch (err) {
      await admin.auth.admin.deleteUser(userId);
      console.error('Create user rollback:', err);
      return NextResponse.json({ error: 'Failed to save user profile' }, { status: 500 });
    }
  }

  return NextResponse.json(
    {
      userId: crypto.randomUUID(),
      phoneE164: e164,
      pinPlain,
      demoMode: true,
    },
    { status: 201 },
  );
}
