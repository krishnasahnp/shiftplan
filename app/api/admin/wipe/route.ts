import { NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth/session';
import { isAdminConfigured, supabaseAdmin } from '@/lib/supabase/admin';

export const runtime = 'nodejs';

export async function POST() {
  const session = await getServerSession();
  if (!session || session.role !== 'supervisor') {
    return NextResponse.json({ error: 'Forbidden: supervisor only' }, { status: 403 });
  }

  if (isAdminConfigured()) {
    const admin = supabaseAdmin();
    const orgId = session.orgId;

    // Org-scoped tables in dependency order
    const orgTables = [
      'report_exports',
      'report_schedules',
      'notifications',
      'attendance_edits',
      'attendance',
      'tasks',
      'shifts',
      'roster_templates',
      'groups',
      'member_pay_rates',
      'billing_rates',
      'member_details',
      'pay_items',
      'pay_runs',
      'payment_requests',
      'workplaces',
      'audit_log',
    ];
    for (const table of orgTables) {
      await admin.from(table).delete().eq('org_id', orgId);
    }

    // Delete all non-supervisor team members & their credentials/tokens, keeping only supervisor profile & login
    const { data: nonSups } = await admin
      .from('profiles')
      .select('id')
      .eq('org_id', orgId)
      .neq('role', 'supervisor');
    const nonSupIds = (nonSups ?? []).map((p) => p.id);
    if (nonSupIds.length > 0) {
      await admin.from('push_tokens').delete().in('user_id', nonSupIds);
      await admin.from('notification_recipients').delete().in('user_id', nonSupIds);
      await admin.from('pin_credentials').delete().in('user_id', nonSupIds);
      await admin.from('profiles').delete().in('id', nonSupIds);
    }
  }

  return NextResponse.json({ ok: true, wipedAt: new Date().toISOString() });
}
