export type UserRole = 'supervisor' | 'workplace_manager' | 'team_member';
export type ThemePref = 'system' | 'light' | 'dark';
export type ShiftSource = 'template' | 'override' | 'manual';
export type ShiftStatus = 'scheduled' | 'cancelled' | 'completed' | 'missed';
export type CheckinMethod = 'geofence' | 'photo' | 'manual';
export type AttendanceStatus = 'open' | 'closed' | 'flagged' | 'approved' | 'rejected';
export type TaskStatus = 'todo' | 'in_progress' | 'done';
export type NotifPriority = 'normal' | 'urgent';
export type AudienceType =
  | 'user'
  | 'group'
  | 'workplace'
  | 'all_workplaces'
  | 'supervisors'
  | 'workplace_managers';
export type NotifStatus = 'draft' | 'scheduled' | 'sending' | 'sent' | 'failed' | 'cancelled';
export type PayStatus = 'unpaid' | 'scheduled' | 'paid';
export type PayRunStatus = 'draft' | 'finalised' | 'closed';

export interface Organization {
  id: string;
  name: string;
  currency: string;
  default_timezone: string;
  late_grace_minutes: number;
  late_rule: {
    type: 'none' | 'per_minute' | 'round_up_15' | 'fixed_penalty' | 'percent';
    amount?: number;
    percent?: number;
  };
  photo_retention_days: number;
}

export interface Profile {
  id: string;
  org_id: string;
  role: UserRole;
  full_name: string;
  phone_e164: string;
  email: string | null;
  avatar_path: string | null;
  gender?: 'male' | 'female' | 'other' | null;
  timezone: string | null;
  theme: ThemePref;
  must_change_pin: boolean;
  is_active: boolean;
  hours_per_day?: number | null;
  hours_per_week?: number | null;
  updated_at: string;
}

export interface Workplace {
  id: string;
  org_id: string;
  name: string;
  address: string | null;
  google_place_id?: string | null;
  lat: number;
  lng: number;
  geofence_radius_m: number;
  timezone: string;
  contact_name: string | null;
  contact_phone_e164: string | null;
  color: string;
  archived_at: string | null;
  updated_at: string;
}

export interface Group {
  id: string;
  org_id: string;
  workplace_id: string | null;
  name: string;
  color: string | null;
  member_ids?: string[];
  updated_at?: string;
}

export interface RosterTemplate {
  id: string;
  org_id: string;
  workplace_id: string;
  user_id: string;
  weekday: number | null; // 0=Mon..6=Sun, null=every day
  start_time: string; // HH:mm
  end_time: string;
  break_minutes: number;
  effective_from: string; // YYYY-MM-DD
  effective_to: string | null;
}

export interface Shift {
  id: string;
  org_id: string;
  workplace_id: string;
  user_id: string;
  template_id: string | null;
  shift_date: string; // YYYY-MM-DD
  start_at: string; // ISO UTC
  end_at: string; // ISO UTC
  break_minutes: number;
  source: ShiftSource;
  status: ShiftStatus;
  roster_track?: 'manager' | 'team';
  note: string | null;
  updated_at: string;
  deleted_at?: string | null;
}

export interface Attendance {
  id: string;
  client_id: string;
  org_id: string;
  workplace_id: string;
  user_id: string;
  shift_id: string | null;
  check_in_at: string;
  check_in_device_at?: string | null;
  check_in_method: CheckinMethod;
  check_in_lat?: number | null;
  check_in_lng?: number | null;
  check_in_accuracy_m?: number | null;
  check_in_distance_m?: number | null;
  check_in_photo_path?: string | null;
  check_out_at?: string | null;
  check_out_device_at?: string | null;
  check_out_method?: CheckinMethod | null;
  check_out_lat?: number | null;
  check_out_lng?: number | null;
  check_out_accuracy_m?: number | null;
  check_out_distance_m?: number | null;
  check_out_photo_path?: string | null;
  late_minutes: number;
  break_minutes: number;
  worked_minutes: number | null;
  offline_captured: boolean;
  status: AttendanceStatus;
  flag_reason?: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  updated_at: string;
  _sync?: 'synced' | 'pending' | 'error';
}

export interface TaskItem {
  id: string;
  org_id: string;
  workplace_id: string;
  assignee_id: string | null;
  task_date: string; // YYYY-MM-DD
  title: string;
  description: string | null;
  status: TaskStatus;
  position: number;
  due_time: string | null;
  completed_at: string | null;
  updated_at: string;
  deleted_at?: string | null;
  _sync?: 'synced' | 'pending' | 'error';
}

export interface NotificationItem {
  id: string;
  org_id: string;
  sender_id: string | null;
  kind: 'message' | 'late_alert' | 'shift_reminder' | 'pay_update' | 'system';
  title: string;
  body: string;
  priority: NotifPriority;
  audience: AudienceType;
  audience_ref: string | null;
  deep_link: string | null;
  send_email: boolean;
  scheduled_at: string | null;
  status: NotifStatus;
  sent_at: string | null;
  created_at: string;
  read_at?: string | null;
  acknowledged_at?: string | null;
}

export interface PayRate {
  id: string;
  org_id: string;
  user_id: string;
  workplace_id: string | null;
  hourly_rate: number;
  effective_from: string;
  effective_to: string | null;
}

export interface BillingRate {
  id: string;
  org_id: string;
  workplace_id: string;
  user_id: string | null;
  hourly_rate: number;
  effective_from: string;
  effective_to: string | null;
}

export interface PayRun {
  id: string;
  org_id: string;
  period_start: string;
  period_end: string;
  status: PayRunStatus;
  created_at: string;
}

export interface PayItem {
  id: string;
  pay_run_id: string;
  org_id: string;
  user_id: string;
  minutes_worked: number;
  late_minutes: number;
  breakdown: Array<{
    workplaceId: string;
    workplaceName?: string;
    rate: number;
    minutes: number;
    amount: number;
  }>;
  gross: number;
  late_deduction: number;
  adjustment: number;
  adjustment_reason: string | null;
  net: number;
  status: PayStatus;
  pay_date: string | null;
  paid_at: string | null;
  payment_method: string | null;
  payment_ref: string | null;
}

export interface PaymentRequest {
  id: string;
  org_id: string;
  user_id: string;
  amount: number;
  note: string;
  status: 'pending' | 'approved' | 'paid' | 'declined';
  created_at: string;
}

export interface ReportExportRecord {
  id: string;
  org_id: string;
  scope: 'team' | 'group' | 'workplace' | 'all';
  scope_ref_id: string | null;
  scope_name: string;
  period_type: 'day' | 'week' | 'month' | 'custom';
  date_from: string;
  date_to: string;
  format: 'pdf' | 'xlsx' | 'csv';
  include_money: boolean;
  delivery_mode: 'download' | 'email' | 'public_link';
  recipient_email: string | null;
  public_token: string | null;
  status: 'queued' | 'generating' | 'ready' | 'sent' | 'failed';
  progress: number;
  row_count: number;
  total_minutes: number;
  created_at: string;
}

export interface OutboxOp {
  seq?: number;
  id: string;
  type:
    | 'attendance.checkin'
    | 'attendance.checkout'
    | 'task.move'
    | 'task.create'
    | 'notification.read'
    | 'notification.ack'
    | 'notification.send'
    | 'workplace.upsert'
    | 'workplace.delete'
    | 'group.upsert'
    | 'group.delete'
    | 'shift.upsert'
    | 'shift.delete'
    | 'task.upsert'
    | 'task.delete'
    | 'workplace_member.upsert'
    | 'profile.update'
    | 'profile.delete'
    | 'attendance.update'
    | 'pay_item.upsert'
    | 'payment_request.upsert';
  payload: Record<string, unknown>;
  created_at: string;
  attempts: number;
  status: 'pending' | 'error';
  last_error?: string;
}
