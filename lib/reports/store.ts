import 'server-only';
import type { ReportRow } from './export';

export interface StoredReportExport {
  id: string;
  orgId: string;
  scope: 'team' | 'group' | 'workplace' | 'all';
  scopeRefId: string | null;
  scopeName: string;
  periodType: 'day' | 'week' | 'month' | 'custom';
  dateFrom: string;
  dateTo: string;
  format: 'pdf' | 'xlsx' | 'csv';
  includeMoney: boolean;
  deliveryMode: 'download' | 'email' | 'public_link';
  recipientEmail: string | null;
  publicToken: string;
  status: 'queued' | 'generating' | 'ready' | 'sent' | 'failed';
  progress: number;
  rows: ReportRow[];
  totalMinutes: number;
  createdAt: string;
}

const globalStore = globalThis as unknown as {
  __shiftpilotReportStore?: Map<string, StoredReportExport>;
  __shiftpilotReportTokens?: Map<string, string>;
};

const reportById =
  globalStore.__shiftpilotReportStore ??
  (globalStore.__shiftpilotReportStore = new Map<string, StoredReportExport>());
const idByToken =
  globalStore.__shiftpilotReportTokens ??
  (globalStore.__shiftpilotReportTokens = new Map<string, string>());

export function saveMemoryReport(rec: StoredReportExport) {
  reportById.set(rec.id, rec);
  idByToken.set(rec.publicToken, rec.id);
}

export function getMemoryReportById(id: string): StoredReportExport | undefined {
  return reportById.get(id);
}

export function getMemoryReportByToken(token: string): StoredReportExport | undefined {
  const id = idByToken.get(token);
  return id ? reportById.get(id) : undefined;
}
