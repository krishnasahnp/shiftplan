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
    ];
    for (const table of tables) {
      await admin.from(table).delete().eq('org_id', orgId);
    }
  }

  return NextResponse.json({ ok: true, wipedAt: new Date().toISOString() });
}
