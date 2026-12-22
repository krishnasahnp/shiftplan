import { NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth/session';
import { isAdminConfigured, supabaseAdmin } from '@/lib/supabase/admin';
import { getMemoryReportById } from '@/lib/reports/store';

export const runtime = 'nodejs';

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  const mem = getMemoryReportById(id);
  if (mem) {
    return NextResponse.json({
      id: mem.id,
      status: mem.status,
      progress: mem.progress,
      publicToken: mem.publicToken,
      format: mem.format,
      createdAt: mem.createdAt,
    });
  }

  if (isAdminConfigured() && !session.isDemo) {
    const admin = supabaseAdmin();
    const { data } = await admin
      .from('report_exports')
      .select('id, status, progress, public_token, format, created_at')
      .eq('id', id)
      .eq('org_id', session.orgId)
      .maybeSingle();

    if (data) {
      return NextResponse.json({
        id: data.id,
        status: data.status,
        progress: data.progress,
        publicToken: data.public_token,
        format: data.format,
        createdAt: data.created_at,
      });
    }
  }

  return NextResponse.json({ error: 'Report not found' }, { status: 404 });
}
