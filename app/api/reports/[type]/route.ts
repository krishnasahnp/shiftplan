import { NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth/session';
import { buildCsvReport, buildXlsxReport, type ReportRow } from '@/lib/reports/export';
import { buildPdfReport } from '@/lib/reports/pdf';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(
  req: Request,
  context: { params: Promise<{ type: string }> },
) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { type } = await context.params;
  const body = (await req.json()) as {
    format?: 'csv' | 'xlsx' | 'pdf';
    includeMoney?: boolean;
    periodLabel?: string;
    rows?: ReportRow[];
  };

  // Hard server enforcement: only supervisors can include money
  const includeMoney = session.role === 'supervisor' && Boolean(body.includeMoney);
  const rows = (body.rows ?? []).map((r) =>
    includeMoney
      ? r
      : {
          date: r.date,
          workplaceName: r.workplaceName,
          memberName: r.memberName,
          checkIn: r.checkIn,
          checkOut: r.checkOut,
          workedMinutes: r.workedMinutes,
          lateMinutes: r.lateMinutes,
          status: r.status,
        },
  );

  const model = {
    title: `ShiftPilot ${type.toUpperCase()} Report`,
    periodLabel: body.periodLabel ?? 'Selected Period',
    includeMoney,
    rows,
  };

  const fmt = body.format ?? 'csv';
  if (fmt === 'pdf') {
    const pdfBuf = await buildPdfReport(model);
    return new NextResponse(new Uint8Array(pdfBuf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="shiftpilot-${type}.pdf"`,
      },
    });
  }
  if (fmt === 'xlsx') {
    const buf = await buildXlsxReport(model);
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="shiftpilot-${type}.xlsx"`,
      },
    });
  }

  const csvBuf = buildCsvReport(model);
  return new NextResponse(new Uint8Array(csvBuf), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="shiftpilot-${type}.csv"`,
    },
  });
}
