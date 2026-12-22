import Dexie, { type Table } from 'dexie';
import type {
  Attendance,
  BillingRate,
  Group,
  NotificationItem,
  OutboxOp,
  PayItem,
  PayRate,
  PayRun,
  PaymentRequest,
  Profile,
  ReportExportRecord,
  RosterTemplate,
  Shift,
  TaskItem,
  Workplace,
} from '@/lib/types';

export interface MetaRecord {
  key: string;
  value: unknown;
}

export interface BlobRecord {
  id: string;
  blob: Blob;
  path: string;
  created_at: string;
}

export interface WorkplaceLink {
  id: string; // `${workplace_id}:${user_id}`
  workplace_id: string;
  user_id: string;
}

class ShiftPilotDB extends Dexie {
  meta!: Table<MetaRecord, string>;
  profiles!: Table<Profile, string>;
  workplaces!: Table<Workplace, string>;
  workplace_members!: Table<WorkplaceLink, string>;
  workplace_managers!: Table<WorkplaceLink, string>;
  groups!: Table<Group, string>;
  roster_templates!: Table<RosterTemplate, string>;
  shifts!: Table<Shift, string>;
  attendance!: Table<Attendance, string>;
  tasks!: Table<TaskItem, string>;
  notifications!: Table<NotificationItem, string>;
  pay_rates!: Table<PayRate, string>;
  billing_rates!: Table<BillingRate, string>;
  pay_runs!: Table<PayRun, string>;
  pay_items!: Table<PayItem, string>;
  payment_requests!: Table<PaymentRequest, string>;
  report_exports!: Table<ReportExportRecord, string>;
  outbox!: Table<OutboxOp, number>;
  blobs!: Table<BlobRecord, string>;

  constructor() {
    super('shiftpilot');
    this.version(1).stores({
      meta: 'key',
      profiles: 'id, role, updated_at',
      workplaces: 'id, updated_at',
      workplace_members: 'id, workplace_id, user_id',
      workplace_managers: 'id, workplace_id, user_id',
      groups: 'id',
      roster_templates: 'id, workplace_id, user_id',
      shifts: 'id, [workplace_id+shift_date], [user_id+shift_date], updated_at',
      attendance: 'id, client_id, [user_id+check_in_at], [workplace_id+check_in_at], updated_at, _sync',
      tasks: 'id, [workplace_id+task_date], assignee_id, updated_at, _sync',
      notifications: 'id, created_at, read_at',
      pay_rates: 'id, user_id, effective_from',
      billing_rates: 'id, workplace_id, user_id, effective_from',
      pay_runs: 'id, period_start',
      pay_items: 'id, user_id, pay_run_id',
      payment_requests: 'id, user_id, status, created_at',
      report_exports: 'id, scope, scope_ref_id, created_at',
      outbox: '++seq, id, type, created_at, attempts, status',
      blobs: 'id',
    });
    this.version(2).stores({
      payment_requests: 'id, user_id, status, created_at',
    });
    this.version(3).stores({
      report_exports: 'id, scope, scope_ref_id, created_at',
    });
  }
}

export const db = new ShiftPilotDB();
