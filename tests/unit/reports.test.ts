import { describe, expect, it } from 'vitest';
import { buildCsvReport, buildXlsxReport } from '@/lib/reports/export';
import { buildPdfReport } from '@/lib/reports/pdf';

describe('lib/reports/export', () => {
  const sampleRows = [
    {
      date: '2026-12-21',
      workplaceName: 'Canary Wharf Tower',
      memberName: 'Alex Rivera',
      checkIn: '09:00',
      checkOut: '17:00',
      workedMinutes: 450,
      lateMinutes: 0,
      status: 'approved',
      payRate: 14.5,
      labourCost: 108.75,
      billingRate: 22.0,
      billableAmount: 165.0,
    },
  ];

  it('omits money columns in CSV when includeMoney is false', () => {
    const csv = buildCsvReport({
      title: 'Weekly',
      periodLabel: 'Dec',
      includeMoney: false,
      rows: sampleRows,
    }).toString('utf8');

    expect(csv).toContain('Canary Wharf Tower');
    expect(csv).not.toContain('Pay Rate');
    expect(csv).not.toContain('165.00');
  });

  it('includes money columns in CSV & builds valid XLSX when includeMoney is true', async () => {
    const csv = buildCsvReport({
      title: 'Weekly',
      periodLabel: 'Dec',
      includeMoney: true,
      rows: sampleRows,
    }).toString('utf8');
    expect(csv).toContain('Billing Rate');
    expect(csv).toContain('165.00');

    const xlsx = await buildXlsxReport({
      title: 'Weekly',
      periodLabel: 'Dec',
      includeMoney: true,
      rows: sampleRows,
    });
    expect(xlsx.byteLength).toBeGreaterThan(1000);

    const pdf = await buildPdfReport({
      title: 'Weekly PDF',
      periodLabel: 'Dec',
      includeMoney: false,
      rows: sampleRows,
    });
    expect(pdf.byteLength).toBeGreaterThan(500);
    expect(pdf.toString('utf8', 0, 4)).toBe('%PDF');
  });
});
