'use client';
import * as React from 'react';
import { useParams } from 'next/navigation';
import { Download, FileSpreadsheet, Clock, Calendar } from 'lucide-react';
import { formatHM, toDecimalHours } from '@/lib/time';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

interface PublicReportData {
  scopeName: string;
  periodType: string;
  dateFrom: string;
  dateTo: string;
  totalMinutes: number;
  createdAt: string;
  rows: Array<{
    date: string;
    workplaceName: string;
    memberName: string;
    checkIn: string;
    checkOut: string;
    workedMinutes: number;
    lateMinutes: number;
    status: string;
  }>;
}

export default function PublicSharedReportPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token || '';
  const [data, setData] = React.useState<PublicReportData | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!token) return;
    fetch(`/api/reports/public/${encodeURIComponent(token)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error('This shared report link has expired or was not found.');
        return res.json();
      })
      .then(setData)
      .catch((e: Error) => setError(e.message));
  }, [token]);

  if (error) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
        <FileSpreadsheet className="h-12 w-12 text-muted-foreground mb-3" />
        <h1 className="text-xl font-bold">Report Unavailable</h1>
        <p className="mt-1 text-sm text-muted-foreground">{error}</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex flex-1 items-center justify-center p-6 text-sm text-muted-foreground">
        Loading shared report...
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-background px-4 py-6 safe-top safe-bottom space-y-4">
      <div className="rounded-[24px] bg-gradient-to-br from-[#04142e] via-[#004aad] to-[#1a75ff] p-5 text-white">
        <Badge variant="secondary" className="mb-2">
          Shared Timesheet Report
        </Badge>
        <h1 className="text-xl font-bold">{data.scopeName}</h1>
        <p className="mt-1 flex items-center gap-1.5 text-xs text-white/80">
          <Calendar className="h-3.5 w-3.5" />
          {data.dateFrom} → {data.dateTo} ({data.periodType})
        </p>
        <div className="mt-3 flex items-center gap-4 text-xs font-bold">
          <span className="flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" />
            {formatHM(data.totalMinutes)} ({toDecimalHours(data.totalMinutes).toFixed(2)}h)
          </span>
          <span>{data.rows.length} entries</span>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {(['pdf', 'xlsx', 'csv'] as const).map((fmt) => (
          <Button key={fmt} asChild variant="outline" size="sm">
            <a href={`/api/reports/public/${encodeURIComponent(token)}?download=${fmt}`}>
              <Download className="h-3.5 w-3.5" />
              {fmt.toUpperCase()}
            </a>
          </Button>
        ))}
      </div>

      <Card className="rounded-2xl overflow-hidden">
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-border bg-muted/50 text-left font-bold">
                <th className="px-3 py-2.5">Date</th>
                <th className="px-2 py-2.5">Member</th>
                <th className="px-2 py-2.5">In–Out</th>
                <th className="px-3 py-2.5 text-right">Worked</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((r, i) => (
                <tr key={i} className="border-b border-border/60 last:border-0">
                  <td className="px-3 py-2 tabular-nums">{r.date}</td>
                  <td className="px-2 py-2 font-semibold">{r.memberName}</td>
                  <td className="px-2 py-2 tabular-nums">
                    {r.checkIn}–{r.checkOut}
                  </td>
                  <td className="px-3 py-2 text-right font-bold tabular-nums">
                    {formatHM(r.workedMinutes)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
