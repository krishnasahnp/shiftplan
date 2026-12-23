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
import { upsertDemoUser } from '@/lib/auth/demo-store';

export const runtime = 'nodejs';

const CreateUserSchema = z.object({
  fullName: z.string().min(2),
  phone: z.string().min(6),
  email: z.string().email().optional().or(z.literal('')),
  role: z.enum(['workplace_manager', 'team_member']),
  gender: z.enum(['male', 'female', 'other']).optional(),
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

  if (isAdminConfigured()) {
    const admin = supabaseAdmin();
    const email = syntheticEmail(e164);

    // Ensure organization exists (handles supervisor demo session creating real users)
    await admin
      .from('organizations')
      .upsert({ id: session.orgId, name: 'ShiftPlan Operations' }, { onConflict: 'id' });

    let userId: string | null = null;
    let createdNewAuth = false;
    const { data: created, error: authErr } = await admin.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: { full_name: d.fullName },
    });
    if (created?.user) {
      userId = created.user.id;
      createdNewAuth = true;
    } else {
      // If auth user already exists (e.g. re-created after wipe), reuse it
      const { data: existingProf } = await admin
        .from('profiles')
        .select('id')
        .eq('phone_e164', e164)
        .maybeSingle();
      if (existingProf?.id) {
        userId = existingProf.id;
      } else {
        const { data: listData } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
        const found = listData?.users?.find((u) => u.email?.toLowerCase() === email.toLowerCase());
        if (found) userId = found.id;
      }
    }

    if (userId) {
      try {
        const pinHash = await hashPin(pinPlain);
        const { error: profErr } = await admin.from('profiles').upsert(
          {
            id: userId,
            org_id: session.orgId,
            role: d.role,
            full_name: d.fullName,
            phone_e164: e164,
            email: d.email || null,
            is_active: true,
            must_change_pin: false,
          },
          { onConflict: 'id' },
        );
        if (profErr) throw profErr;

        await admin
          .from('pin_credentials')
          .upsert({ user_id: userId, pin_hash: pinHash, failed_attempts: 0, locked_until: null, lock_count: 0 }, { onConflict: 'user_id' });

        if (d.role === 'team_member') {
          await admin.from('member_details').upsert(
            {
              user_id: userId,
              org_id: session.orgId,
              hours_per_day: d.hoursPerDay ?? 8,
              hours_per_week: d.hoursPerWeek ?? 40,
            },
            { onConflict: 'user_id' },
          );
          if (d.workplaceIds.length) {
            await admin.from('workplace_members').upsert(
              d.workplaceIds.map((wid) => ({ workplace_id: wid, user_id: userId! })),
              { onConflict: 'workplace_id,user_id' },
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
                user_id: userId!,
                hourly_rate: b.hourlyRate,
                effective_from: new Date().toISOString().slice(0, 10),
                created_by: session.userId,
              })),
            );
          }
        } else if (d.workplaceIds.length) {
          await admin.from('workplace_managers').upsert(
            d.workplaceIds.map((wid) => ({ workplace_id: wid, user_id: userId! })),
            { onConflict: 'workplace_id,user_id' },
          );
        }

        upsertDemoUser({
          id: userId,
          orgId: session.orgId,
          role: d.role,
          fullName: d.fullName,
          phone: e164,
          pin: pinPlain,
          mustChangePin: false,
        });

        return NextResponse.json({ userId, phoneE164: e164, pinPlain }, { status: 201 });
      } catch (err) {
        if (createdNewAuth) {
          await admin.auth.admin.deleteUser(userId).catch(() => {});
        }
        console.error('Create user rollback:', err);
        if (!session.isDemo) {
          return NextResponse.json({ error: authErr?.message || 'Failed to save user profile' }, { status: 500 });
        }
      }
    } else if (!session.isDemo) {
      return NextResponse.json({ error: authErr?.message || 'Failed to create auth user' }, { status: 400 });
    }
  }

  const demoUserId = crypto.randomUUID();
  upsertDemoUser({
    id: demoUserId,
    orgId: session.orgId,
    role: d.role,
    fullName: d.fullName,
    phone: e164,
    pin: pinPlain,
    mustChangePin: false,
  });

  return NextResponse.json(
    {
      userId: demoUserId,
      phoneE164: e164,
      pinPlain,
      demoMode: true,
    },
    { status: 201 },
  );
}
