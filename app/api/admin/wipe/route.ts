import { NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth/session';
import { isAdminConfigured, supabaseAdmin } from '@/lib/supabase/admin';

export const runtime = 'nodejs';

export async function POST() {
  const session = await getServerSession();
  if (!session || session.role !== 'supervisor') {
    return NextResponse.json({ error: 'Forbidden: supervisor only' }, { status: 403 });
  }

  if (isAdminConfigured() && !session.isDemo) {
    const admin = supabaseAdmin();
    const orgId = session.orgId;
    const tables = [
      'report_exports',
      'notifications',
      'timesheet_entries',
      'attendance_logs',
      'tasks',
      'shifts',
      'workplace_members',
      'workplaces',
      'payroll_runs',
      'push_tokens',
    ];
    for (const table of tables) {
      await admin.from(table).delete().eq('org_id', orgId);
    }

    // Delete all non-supervisor team members & their credentials, keeping only supervisor profile & login
    const { data: nonSups } = await admin
      .from('profiles')
      .select('id')
      .eq('org_id', orgId)
      .neq('role', 'supervisor');
    const nonSupIds = (nonSups ?? []).map((p) => p.id);
    if (nonSupIds.length > 0) {
      await admin.from('pin_credentials').delete().in('user_id', nonSupIds);
      await admin.from('profiles').delete().in('id', nonSupIds);
    }
  }

  return NextResponse.json({ ok: true, wipedAt: new Date().toISOString() });
}
