import { NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth/session';
import { isAdminConfigured, supabaseAdmin } from '@/lib/supabase/admin';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const since = searchParams.get('since') || '1970-01-01T00:00:00.000Z';
  const serverTime = new Date().toISOString();

  if (!isAdminConfigured()) {
    return NextResponse.json({
      serverTime,
      demoMode: true,
      tables: {},
    });
  }

  const admin = supabaseAdmin();
  const isSupervisor = session.role === 'supervisor';
  const isMember = session.role === 'team_member';

  const [
    { data: workplaces },
    { data: profiles },
    { data: workplace_members },
    { data: workplace_managers },
    { data: groups },
    { data: roster_templates },
    { data: shifts },
    { data: attendance },
    { data: tasks },
    { data: notifications },
    { data: pay_rates },
    { data: billing_rates },
    { data: pay_runs },
    { data: pay_items },
    { data: payment_requests },
    { data: report_exports },
  ] = await Promise.all([
    admin.from('workplaces').select('*').eq('org_id', session.orgId).gt('updated_at', since).limit(500),
    admin.from('profiles').select('*').eq('org_id', session.orgId).gt('updated_at', since).limit(500),
    admin.from('workplace_members').select('*').limit(1000),
    admin.from('workplace_managers').select('*').limit(500),
    admin.from('groups').select('*').eq('org_id', session.orgId).gt('updated_at', since).limit(500),
    admin.from('roster_templates').select('*').eq('org_id', session.orgId).gt('updated_at', since).limit(500),
    admin.from('shifts').select('*').eq('org_id', session.orgId).gt('updated_at', since).limit(1000),
    isMember
      ? admin.from('attendance').select('*').eq('user_id', session.userId).gt('updated_at', since).limit(1000)
      : admin.from('attendance').select('*').eq('org_id', session.orgId).gt('updated_at', since).limit(1000),
    admin.from('tasks').select('*').eq('org_id', session.orgId).gt('updated_at', since).limit(1000),
    admin.from('notifications').select('*').eq('org_id', session.orgId).gt('created_at', since).limit(500),
    isSupervisor
      ? admin.from('member_pay_rates').select('*').eq('org_id', session.orgId).limit(500)
      : Promise.resolve({ data: [] }),
    isSupervisor
      ? admin.from('billing_rates').select('*').eq('org_id', session.orgId).limit(500)
      : Promise.resolve({ data: [] }),
    isSupervisor
      ? admin.from('pay_runs').select('*').eq('org_id', session.orgId).gt('updated_at', since).limit(100)
      : Promise.resolve({ data: [] }),
    isSupervisor
      ? admin.from('pay_items').select('*').eq('org_id', session.orgId).gt('updated_at', since).limit(1000)
      : isMember
        ? admin.from('pay_items').select('*').eq('user_id', session.userId).gt('updated_at', since).limit(500)
        : Promise.resolve({ data: [] }),
    isSupervisor
      ? admin.from('payment_requests').select('*').eq('org_id', session.orgId).gt('created_at', since).limit(500)
      : isMember
        ? admin.from('payment_requests').select('*').eq('user_id', session.userId).gt('created_at', since).limit(200)
        : Promise.resolve({ data: [] }),
    admin.from('report_exports').select('*').eq('org_id', session.orgId).gt('created_at', since).limit(200),
  ]);

  return NextResponse.json({
    serverTime,
    tables: {
      workplaces: workplaces ?? [],
      profiles: profiles ?? [],
      workplace_members: (workplace_members ?? []).map((l: { workplace_id: string; user_id: string }) => ({
        id: `${l.workplace_id}:${l.user_id}`,
        workplace_id: l.workplace_id,
        user_id: l.user_id,
      })),
      workplace_managers: (workplace_managers ?? []).map((l: { workplace_id: string; user_id: string }) => ({
        id: `${l.workplace_id}:${l.user_id}`,
        workplace_id: l.workplace_id,
        user_id: l.user_id,
      })),
      groups: groups ?? [],
      roster_templates: roster_templates ?? [],
      shifts: shifts ?? [],
      attendance: attendance ?? [],
      tasks: tasks ?? [],
      notifications: notifications ?? [],
      pay_rates: pay_rates ?? [],
      billing_rates: billing_rates ?? [],
      pay_runs: pay_runs ?? [],
      pay_items: pay_items ?? [],
      payment_requests: payment_requests ?? [],
      report_exports: report_exports ?? [],
    },
  });
}
