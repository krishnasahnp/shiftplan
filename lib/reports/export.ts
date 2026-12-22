import ExcelJS from 'exceljs';
import { formatHM, toDecimalHours } from '@/lib/time';

export interface ReportRow {
  date: string;
  workplaceName: string;
  memberName: string;
  checkIn: string;
  checkOut: string;
  workedMinutes: number;
  lateMinutes: number;
  status: string;
  payRate?: number;
  labourCost?: number;
  billingRate?: number;
  billableAmount?: number;
}

export interface ReportModel {
  title: string;
  periodLabel: string;
  includeMoney: boolean;
  rows: ReportRow[];
}

export function buildCsvReport(model: ReportModel): Buffer {
  const headers = [
    'Date',
    'Workplace',
    'Member',
    'Check In',
    'Check Out',
    'Worked (h:mm)',
    'Worked (dec)',
    'Late (min)',
    'Status',
    ...(model.includeMoney
      ? ['Pay Rate (£/h)', 'Labour Cost (£)', 'Billing Rate (£/h)', 'Billable (£)']
      : []),
  ];

  const escape = (v: string | number) => {
    const s = String(v);
    return s.includes(',') || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const lines = [
    headers.map(escape).join(','),
    ...model.rows.map((r) =>
      [
        r.date,
        r.workplaceName,
        r.memberName,
        r.checkIn,
        r.checkOut,
        formatHM(r.workedMinutes),
        toDecimalHours(r.workedMinutes).toFixed(2),
        r.lateMinutes,
        r.status,
        ...(model.includeMoney
          ? [
              (r.payRate ?? 0).toFixed(2),
              (r.labourCost ?? 0).toFixed(2),
              (r.billingRate ?? 0).toFixed(2),
              (r.billableAmount ?? 0).toFixed(2),
            ]
          : []),
      ]
        .map(escape)
        .join(','),
    ),
  ];

  return Buffer.from('\uFEFF' + lines.join('\r\n'), 'utf8');
}

export async function buildXlsxReport(model: ReportModel): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'ShiftPilot';
  const ws = wb.addWorksheet('Attendance Report');

  const cols: Partial<ExcelJS.Column>[] = [
    { header: 'Date', key: 'date', width: 14 },
    { header: 'Workplace', key: 'workplaceName', width: 22 },
    { header: 'Member', key: 'memberName', width: 22 },
    { header: 'Check In', key: 'checkIn', width: 10 },
    { header: 'Check Out', key: 'checkOut', width: 10 },
    { header: 'Worked (h:mm)', key: 'hm', width: 14 },
    { header: 'Worked (dec)', key: 'dec', width: 14 },
    { header: 'Late (min)', key: 'lateMinutes', width: 12 },
    { header: 'Status', key: 'status', width: 12 },
  ];

  if (model.includeMoney) {
    cols.push(
      { header: 'Pay Rate', key: 'payRate', width: 12 },
      { header: 'Labour Cost', key: 'labourCost', width: 14 },
      { header: 'Billing Rate', key: 'billingRate', width: 14 },
      { header: 'Billable', key: 'billableAmount', width: 14 },
    );
  }

  ws.columns = cols;
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF004AAD' },
  };

  for (const r of model.rows) {
    ws.addRow({
      ...r,
      hm: formatHM(r.workedMinutes),
      dec: toDecimalHours(r.workedMinutes),
    });
  }

  const decCol = ws.getColumn('dec');
  decCol.numFmt = '0.00';

  if (model.includeMoney) {
    ['payRate', 'labourCost', 'billingRate', 'billableAmount'].forEach((k) => {
      ws.getColumn(k).numFmt = '£#,##0.00';
    });
  }

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
