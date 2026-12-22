import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isAdminConfigured, supabaseAdmin } from '@/lib/supabase/admin';
import { supabaseServer } from '@/lib/supabase/server';
import { dummyVerifyPin, normalisePhoneE164, syntheticEmail, verifyPin } from '@/lib/auth/pin';
import { findDemoUserByPhone } from '@/lib/auth/demo-store';
import { assertLoginRateLimit, clientIp } from '@/lib/auth/ratelimit';

export const runtime = 'nodejs';

const LoginSchema = z.object({
  phone: z.string().min(6),
  pin: z.string().regex(/^\d{4}$/, 'PIN must be 4 digits'),
});

// Built-in demo accounts when Supabase env is not configured
const DEMO_ACCOUNTS: Record<
  string,
  { id: string; orgId: string; role: 'supervisor' | 'workplace_manager' | 'team_member'; fullName: string; pin: string; mustChangePin: boolean }
> = {
  '+447879920582': {
    id: '00000000-0000-0000-0000-000000000001',
    orgId: '10000000-0000-0000-0000-000000000001',
    role: 'supervisor',
    fullName: 'Sarah Jenkins (Supervisor)',
    pin: '8055',
    mustChangePin: false,
  },
  '+917879920582': {
    id: '00000000-0000-0000-0000-000000000001',
    orgId: '10000000-0000-0000-0000-000000000001',
    role: 'supervisor',
    fullName: 'Sarah Jenkins (Supervisor)',
    pin: '8055',
    mustChangePin: false,
  },
  '+447700900002': {
    id: '00000000-0000-0000-0000-000000000002',
    orgId: '10000000-0000-0000-0000-000000000001',
    role: 'workplace_manager',
    fullName: 'Marcus Reid (Site Manager)',
    pin: '2589',
    mustChangePin: false,
  },
  '+447700900003': {
    id: '00000000-0000-0000-0000-000000000003',
    orgId: '10000000-0000-0000-0000-000000000001',
    role: 'team_member',
    fullName: 'Alex Rivera',
    pin: '7391',
    mustChangePin: false,
  },
};

const demoLockout = new Map<string, { attempts: number; lockedUntil: number | null; lockCount: number }>();

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid phone number or PIN format.' }, { status: 400 });
    }

    const e164 = normalisePhoneE164(parsed.data.phone);
    if (!e164) {
      return NextResponse.json({ error: 'Enter a valid phone number.' }, { status: 400 });
    }

    const ip = clientIp(req);
    const rate = await assertLoginRateLimit(ip, e164);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many login attempts. Please try again later.' },
        { status: 429 },
      );
    }

    if (isAdminConfigured()) {
      const admin = supabaseAdmin();
      const { data: row } = await admin
        .from('profiles')
        .select(
          'id, org_id, role, full_name, is_active, must_change_pin, pin_credentials(pin_hash, failed_attempts, locked_until, lock_count)',
        )
        .eq('phone_e164', e164)
        .maybeSingle();

      const cred = Array.isArray(row?.pin_credentials)
        ? row?.pin_credentials[0]
        : row?.pin_credentials;

      if (!row || !row.is_active || !cred) {
        const demoMatch = DEMO_ACCOUNTS[e164] ?? findDemoUserByPhone(e164);
        if (!row && demoMatch && demoMatch.pin === parsed.data.pin) {
          const res = NextResponse.json({
            userId: demoMatch.id,
            orgId: demoMatch.orgId,
            role: demoMatch.role,
            fullName: demoMatch.fullName,
            phone: e164,
            mustChangePin: demoMatch.mustChangePin,
            demoMode: true,
          });
          res.cookies.set(
            'shiftpilot_demo_session',
            JSON.stringify({
              userId: demoMatch.id,
              orgId: demoMatch.orgId,
              role: demoMatch.role,
              fullName: demoMatch.fullName,
            }),
            {
              httpOnly: true,
              sameSite: 'lax',
              path: '/',
              maxAge: 60 * 60 * 24 * 30,
            },
          );
          return res;
        }
        await dummyVerifyPin(parsed.data.pin);
        await admin.from('login_attempts').insert({ phone_e164: e164, ip, success: false });
        return NextResponse.json({ error: 'Invalid phone number or PIN.' }, { status: 401 });
      }

      if (cred.locked_until && new Date(cred.locked_until).getTime() > Date.now()) {
        return NextResponse.json(
          { error: 'Account temporarily locked.', lockedUntil: cred.locked_until },
          { status: 423 },
        );
      }

      const valid = await verifyPin(parsed.data.pin, cred.pin_hash);
      if (!valid) {
        const nextAttempts = (cred.failed_attempts ?? 0) + 1;
        const shouldLock = nextAttempts >= 5;
        const lockCount = cred.lock_count ?? 0;
        const lockMinutes = 15 * Math.pow(2, lockCount);
        const lockedUntil = shouldLock
          ? new Date(Date.now() + lockMinutes * 60 * 1000).toISOString()
          : null;

        await admin
          .from('pin_credentials')
          .update({
            failed_attempts: shouldLock ? 0 : nextAttempts,
            locked_until: lockedUntil,
            lock_count: shouldLock ? lockCount + 1 : lockCount,
          })
          .eq('user_id', row.id);

        await admin.from('login_attempts').insert({ phone_e164: e164, ip, success: false });

        if (shouldLock) {
          return NextResponse.json(
            { error: 'Account temporarily locked.', lockedUntil },
            { status: 423 },
          );
        }
        return NextResponse.json(
          {
            error: `Incorrect PIN. ${5 - nextAttempts} attempt${5 - nextAttempts === 1 ? '' : 's'} left.`,
            attemptsLeft: 5 - nextAttempts,
          },
          { status: 401 },
        );
      }

      await admin
        .from('pin_credentials')
        .update({ failed_attempts: 0, locked_until: null, lock_count: 0 })
        .eq('user_id', row.id);
      await admin.from('login_attempts').insert({ phone_e164: e164, ip, success: true });

      const email = syntheticEmail(e164);
      const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
        type: 'magiclink',
        email,
      });
      if (linkErr || !linkData?.properties?.hashed_token) {
        throw linkErr || new Error('Failed to generate session link');
      }

      const supabase = await supabaseServer();
      const { error: otpErr } = await supabase.auth.verifyOtp({
        type: 'magiclink',
        token_hash: linkData.properties.hashed_token,
      });
      if (otpErr) throw otpErr;

      return NextResponse.json({
        userId: row.id,
        orgId: row.org_id,
        role: row.role,
        fullName: row.full_name,
        phone: e164,
        mustChangePin: row.must_change_pin,
      });
    }

    // Local / Demo Mode (when Supabase env is not set)
    const demoState = demoLockout.get(e164) ?? { attempts: 0, lockedUntil: null, lockCount: 0 };
    if (demoState.lockedUntil && demoState.lockedUntil > Date.now()) {
      return NextResponse.json(
        {
          error: 'Account temporarily locked.',
          lockedUntil: new Date(demoState.lockedUntil).toISOString(),
        },
        { status: 423 },
      );
    }

    const account = DEMO_ACCOUNTS[e164] ?? findDemoUserByPhone(e164);
    if (!account || account.pin !== parsed.data.pin) {
      await dummyVerifyPin(parsed.data.pin);
      const nextAttempts = demoState.attempts + 1;
      if (nextAttempts >= 5) {
        const lockMs = 15 * 60 * 1000 * Math.pow(2, demoState.lockCount);
        const lockedUntil = Date.now() + lockMs;
        demoLockout.set(e164, { attempts: 0, lockedUntil, lockCount: demoState.lockCount + 1 });
        return NextResponse.json(
          { error: 'Account temporarily locked.', lockedUntil: new Date(lockedUntil).toISOString() },
          { status: 423 },
        );
      }
      demoLockout.set(e164, { ...demoState, attempts: nextAttempts });
      return NextResponse.json(
        {
          error: `Incorrect PIN. ${5 - nextAttempts} attempt${5 - nextAttempts === 1 ? '' : 's'} left.`,
          attemptsLeft: 5 - nextAttempts,
        },
        { status: 401 },
      );
    }

    demoLockout.delete(e164);

    const res = NextResponse.json({
      userId: account.id,
      orgId: account.orgId,
      role: account.role,
      fullName: account.fullName,
      phone: e164,
      mustChangePin: account.mustChangePin,
      demoMode: true,
    });

    res.cookies.set(
      'shiftpilot_demo_session',
      JSON.stringify({
        userId: account.id,
        orgId: account.orgId,
        role: account.role,
        fullName: account.fullName,
      }),
      {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 30,
      },
    );

    return res;
  } catch (err) {
    console.error('Login error:', err);
    return NextResponse.json({ error: 'Authentication failed.' }, { status: 500 });
  }
}
