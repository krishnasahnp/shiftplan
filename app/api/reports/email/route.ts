import { NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth/session';
import { buildCsvReport, buildXlsxReport, type ReportRow } from '@/lib/reports/export';
import { renderBrandedEmailHtml, sendEmailWithAttachments } from '@/lib/email/transport';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(req: Request) {
  const session = await getServerSession();
  if (!session || session.role === 'team_member') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const body = (await req.json()) as {
    recipients: string[];
    subject: string;
    includeMoney?: boolean;
    allRecipientsAreSupervisors?: boolean;
    rows: ReportRow[];
  };

  // Server rule: money columns only if requester is supervisor AND all recipients are supervisors
  const allowMoney =
    session.role === 'supervisor' &&
    Boolean(body.includeMoney) &&
    Boolean(body.allRecipientsAreSupervisors);

  const model = {
    title: body.subject || 'ShiftPilot Attendance Report',
    periodLabel: 'Report Attachment',
    includeMoney: allowMoney,
    rows: body.rows ?? [],
  };

  const [xlsxBuf, csvBuf] = await Promise.all([
    buildXlsxReport(model),
    Promise.resolve(buildCsvReport(model)),
  ]);

  const result = await sendEmailWithAttachments({
    to: body.recipients,
    subject: model.title,
    html: renderBrandedEmailHtml(
      model.title,
      `<p>Please find attached the ShiftPilot attendance report (${model.rows.length} entries).</p>`,
    ),
    attachments: [
      {
        filename: 'shiftpilot-report.xlsx',
        content: xlsxBuf,
        contentType:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      },
      {
        filename: 'shiftpilot-report.csv',
        content: csvBuf,
        contentType: 'text/csv',
      },
    ],
  });

  return NextResponse.json({
    ok: true,
    allowMoney,
    emailResult: result,
  });
}
