import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getServerSession } from '@/lib/auth/session';
import { isAdminConfigured, supabaseAdmin } from '@/lib/supabase/admin';
import { buildCsvReport, buildXlsxReport, type ReportRow } from '@/lib/reports/export';
import { buildPdfReport } from '@/lib/reports/pdf';
import { saveMemoryReport } from '@/lib/reports/store';
import { renderBrandedEmailHtml, sendEmailWithAttachments } from '@/lib/email/transport';

export const runtime = 'nodejs';
export const maxDuration = 60;

const ExportSchema = z.object({
  scope: z.enum(['team', 'group', 'workplace', 'all']),
  scopeRefId: z.string().nullable().optional(),
  scopeName: z.string().min(1),
  periodType: z.enum(['day', 'week', 'month', 'custom']),
  dateFrom: z.string(),
  dateTo: z.string(),
  format: z.enum(['pdf', 'xlsx', 'csv']),
  includeMoney: z.boolean().default(false),
  deliveryMode: z.enum(['download', 'email', 'public_link']),
  recipientEmail: z.string().email().nullable().optional(),
  rows: z.array(z.any()).default([]),
});

export async function POST(req: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json();
  const parsed = ExportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid export request', issues: parsed.error.issues }, { status: 400 });
  }

  const d = parsed.data;
  const allowMoney =
    session.role === 'supervisor' &&
    d.includeMoney &&
    d.deliveryMode !== 'public_link';

  const sanitizedRows: ReportRow[] = (d.rows as ReportRow[]).map((r) =>
    allowMoney
      ? r
      : {
          date: r.date,
          workplaceName: r.workplaceName,
          memberName: r.memberName,
          checkIn: r.checkIn,
          checkOut: r.checkOut,
          workedMinutes: Number(r.workedMinutes ?? 0),
          lateMinutes: Number(r.lateMinutes ?? 0),
          status: r.status,
        },
  );

  const reportId = crypto.randomUUID();
  const publicToken = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  const totalMinutes = sanitizedRows.reduce((s, r) => s + r.workedMinutes, 0);
  const nowIso = new Date().toISOString();

  const model = {
    title: `${d.scopeName} — ${d.periodType.toUpperCase()} Timesheet`,
    periodLabel: `${d.dateFrom} to ${d.dateTo}`,
    includeMoney: allowMoney,
    rows: sanitizedRows,
  };

  let fileBuf: Buffer;
  let mimeType = 'text/csv; charset=utf-8';
  if (d.format === 'pdf') {
    fileBuf = await buildPdfReport(model);
    mimeType = 'application/pdf';
  } else if (d.format === 'xlsx') {
    fileBuf = await buildXlsxReport(model);
    mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  } else {
    fileBuf = buildCsvReport(model);
  }

  const filename = `shiftpilot-${d.scope}-${d.dateFrom}-to-${d.dateTo}.${d.format}`;

  let emailResult: Record<string, unknown> | null = null;
  let finalStatus: 'ready' | 'sent' = 'ready';

  if (d.deliveryMode === 'email' && d.recipientEmail) {
    emailResult = await sendEmailWithAttachments({
      to: [d.recipientEmail],
      subject: `${model.title} (${model.periodLabel})`,
      html: renderBrandedEmailHtml(
        model.title,
        `<p>Attached is the ${d.format.toUpperCase()} timesheet report for <strong>${d.scopeName}</strong> (${model.periodLabel}, ${sanitizedRows.length} entries).</p>`,
      ),
      attachments: [
        {
          filename,
          content: fileBuf,
          contentType: mimeType,
        },
      ],
    });
    finalStatus = 'sent';
  }

  saveMemoryReport({
    id: reportId,
    orgId: session.orgId,
    scope: d.scope,
    scopeRefId: d.scopeRefId ?? null,
    scopeName: d.scopeName,
    periodType: d.periodType,
    dateFrom: d.dateFrom,
    dateTo: d.dateTo,
    format: d.format,
    includeMoney: allowMoney,
    deliveryMode: d.deliveryMode,
    recipientEmail: d.recipientEmail ?? null,
    publicToken,
    status: finalStatus,
    progress: 100,
    rows: sanitizedRows,
    totalMinutes,
    createdAt: nowIso,
  });

  if (isAdminConfigured() && !session.isDemo) {
    try {
      const admin = supabaseAdmin();
      await admin.from('report_exports').insert({
        id: reportId,
        org_id: session.orgId,
        created_by: session.userId,
        scope: d.scope,
        scope_ref_id: d.scopeRefId ?? null,
        scope_name: d.scopeName,
        period_type: d.periodType,
        date_from: d.dateFrom,
        date_to: d.dateTo,
        format: d.format,
        include_money: allowMoney,
        delivery_mode: d.deliveryMode,
        recipient_email: d.recipientEmail ?? null,
        public_token: publicToken,
        status: finalStatus,
        progress: 100,
        row_count: sanitizedRows.length,
        total_minutes: totalMinutes,
        payload_rows: sanitizedRows,
      });
    } catch (e) {
      console.warn('Supabase report_exports insert skipped:', e);
    }
  }

  const origin = process.env.NEXT_PUBLIC_APP_URL || '';
  const publicUrl = `${origin}/r/${publicToken}`;

  return NextResponse.json({
    reportId,
    publicToken,
    publicUrl,
    status: finalStatus,
    progress: 100,
    filename,
    mimeType,
    fileBase64: fileBuf.toString('base64'),
    rowCount: sanitizedRows.length,
    totalMinutes,
    emailResult,
  });
}
