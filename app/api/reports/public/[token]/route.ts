import { NextResponse } from 'next/server';
import { isAdminConfigured, supabaseAdmin } from '@/lib/supabase/admin';
import { buildCsvReport, buildXlsxReport, type ReportRow } from '@/lib/reports/export';
import { buildPdfReport } from '@/lib/reports/pdf';
import { getMemoryReportByToken } from '@/lib/reports/store';

export const runtime = 'nodejs';

export async function GET(
  req: Request,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;
  const { searchParams } = new URL(req.url);
  const downloadFmt = searchParams.get('download') as 'pdf' | 'xlsx' | 'csv' | null;

  let record = getMemoryReportByToken(token);

  if (!record && isAdminConfigured()) {
    const admin = supabaseAdmin();
    const { data } = await admin
      .from('report_exports')
      .select('*')
      .eq('public_token', token)
      .maybeSingle();

    if (data) {
      record = {
        id: data.id,
        orgId: data.org_id,
        scope: data.scope,
        scopeRefId: data.scope_ref_id,
        scopeName: data.scope_name,
        periodType: data.period_type,
        dateFrom: data.date_from,
        dateTo: data.date_to,
        format: data.format,
        includeMoney: false,
        deliveryMode: data.delivery_mode,
        recipientEmail: data.recipient_email,
        publicToken: data.public_token,
        status: data.status,
        progress: data.progress,
        rows: (data.payload_rows ?? []) as ReportRow[],
        totalMinutes: data.total_minutes ?? 0,
        createdAt: data.created_at,
      };
    }
  }

  if (!record) {
    return NextResponse.json({ error: 'Shared report not found' }, { status: 404 });
  }

  if (downloadFmt) {
    const model = {
      title: `${record.scopeName} — ${record.periodType.toUpperCase()} Timesheet`,
      periodLabel: `${record.dateFrom} to ${record.dateTo}`,
      includeMoney: false,
      rows: record.rows,
    };

    if (downloadFmt === 'pdf') {
      const buf = await buildPdfReport(model);
      return new NextResponse(new Uint8Array(buf), {
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="shiftpilot-${record.scope}-${record.dateFrom}.pdf"`,
        },
      });
    }
    if (downloadFmt === 'xlsx') {
      const buf = await buildXlsxReport(model);
      return new NextResponse(new Uint8Array(buf), {
        headers: {
          'Content-Type':
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="shiftpilot-${record.scope}-${record.dateFrom}.xlsx"`,
        },
      });
    }
    const csv = buildCsvReport(model);
    return new NextResponse(new Uint8Array(csv), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="shiftpilot-${record.scope}-${record.dateFrom}.csv"`,
      },
    });
  }

  return NextResponse.json({
    id: record.id,
    scope: record.scope,
    scopeName: record.scopeName,
    periodType: record.periodType,
    dateFrom: record.dateFrom,
    dateTo: record.dateTo,
    totalMinutes: record.totalMinutes,
    rows: record.rows,
    createdAt: record.createdAt,
  });
}
