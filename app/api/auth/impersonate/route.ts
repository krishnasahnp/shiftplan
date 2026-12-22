import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { getServerSession } from '@/lib/auth/session';

export const runtime = 'nodejs';

const ImpersonateSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('start'),
    targetUserId: z.string().min(1),
    targetRole: z.enum(['workplace_manager', 'team_member']),
    targetFullName: z.string().min(1),
    targetPhone: z.string().optional(),
  }),
  z.object({
    action: z.literal('exit'),
  }),
]);

export async function POST(req: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json();
  const parsed = ImpersonateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid impersonation request' }, { status: 400 });
  }

  const cookieStore = await cookies();
  const existingImpersonator = cookieStore.get('shiftplan_impersonator')?.value;

  if (parsed.data.action === 'exit') {
    if (!existingImpersonator) {
      return NextResponse.json({ error: 'Not currently impersonating' }, { status: 400 });
    }
    const sup = JSON.parse(existingImpersonator) as {
      userId: string;
      orgId: string;
      role: 'supervisor';
      fullName: string;
      phone?: string;
    };

    const res = NextResponse.json({
      userId: sup.userId,
      orgId: sup.orgId,
      role: 'supervisor',
      fullName: sup.fullName,
      phone: sup.phone ?? '',
      mustChangePin: false,
      exited: true,
    });

    res.cookies.delete('shiftplan_impersonator');
    res.cookies.set(
      'shiftpilot_demo_session',
      JSON.stringify({
        userId: sup.userId,
        orgId: sup.orgId,
        role: 'supervisor',
        fullName: sup.fullName,
      }),
      { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 30 },
    );
    return res;
  }

  // Only a supervisor (or an active impersonation session originally started by a supervisor) can impersonate
  if (session.role !== 'supervisor' && !existingImpersonator) {
    return NextResponse.json({ error: 'Forbidden: supervisor only' }, { status: 403 });
  }

  const supervisorIdentity = existingImpersonator
    ? JSON.parse(existingImpersonator)
    : {
        userId: session.userId,
        orgId: session.orgId,
        role: 'supervisor' as const,
        fullName: session.fullName,
      };

  const d = parsed.data;
  const res = NextResponse.json({
    userId: d.targetUserId,
    orgId: supervisorIdentity.orgId,
    role: d.targetRole,
    fullName: d.targetFullName,
    phone: d.targetPhone ?? '',
    mustChangePin: false,
    impersonator: supervisorIdentity,
  });

  res.cookies.set('shiftplan_impersonator', JSON.stringify(supervisorIdentity), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24,
  });

  res.cookies.set(
    'shiftpilot_demo_session',
    JSON.stringify({
      userId: d.targetUserId,
      orgId: supervisorIdentity.orgId,
      role: d.targetRole,
      fullName: d.targetFullName,
    }),
    { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 },
  );

  return res;
}
