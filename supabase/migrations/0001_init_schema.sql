-- ShiftPilot 0001: Extensions, Enums, Core Tables & Indexes

create extension if not exists postgis;
create extension if not exists pg_cron;
create extension if not exists pg_net;
create extension if not exists pgcrypto;
create extension if not exists btree_gist;

create type user_role as enum ('supervisor','workplace_manager','team_member');
create type theme_pref as enum ('system','light','dark');
create type shift_source as enum ('template','override','manual');
create type shift_status as enum ('scheduled','cancelled','completed','missed');
create type checkin_method as enum ('geofence','photo','manual');
create type attendance_status as enum ('open','closed','flagged','approved','rejected');
create type task_status as enum ('todo','in_progress','done');
create type notif_priority as enum ('normal','urgent');
create type audience_type as enum ('user','group','workplace','all_workplaces','supervisors','workplace_managers');
create type notif_status as enum ('draft','scheduled','sending','sent','failed','cancelled');
create type pay_status as enum ('unpaid','scheduled','paid');
create type pay_run_status as enum ('draft','finalised','closed');
create type report_cadence as enum ('daily','weekly','monthly');
create type report_format as enum ('pdf','xlsx','csv');

create or replace function touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  currency char(3) not null default 'GBP',
  default_timezone text not null default 'Europe/London',
  late_grace_minutes int not null default 5,
  late_rule jsonb not null default '{"type":"per_minute"}',
  photo_retention_days int not null default 90,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_organizations_updated before update on organizations for each row execute function touch_updated_at();

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  org_id uuid not null references organizations(id),
  role user_role not null,
  full_name text not null,
  phone_e164 text not null unique,
  email text,
  avatar_path text,
  timezone text,
  theme theme_pref not null default 'system',
  must_change_pin boolean not null default true,
  is_active boolean not null default true,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_profiles_org_role on profiles(org_id, role);
create trigger trg_profiles_updated before update on profiles for each row execute function touch_updated_at();

create table pin_credentials (
  user_id uuid primary key references profiles(id) on delete cascade,
  pin_hash text not null,
  failed_attempts int not null default 0,
  locked_until timestamptz,
  lock_count int not null default 0,
  changed_at timestamptz not null default now()
);

create table workplaces (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  name text not null,
  address text,
  google_place_id text,
  location geography(Point, 4326) not null,
  lat double precision generated always as (st_y(location::geometry)) stored,
  lng double precision generated always as (st_x(location::geometry)) stored,
  geofence_radius_m int not null default 100 check (geofence_radius_m between 30 and 500),
  timezone text not null default 'Europe/London',
  contact_name text,
  contact_phone_e164 text,
  color text default '#004aad',
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_workplaces_geo on workplaces using gist(location);
create index idx_workplaces_org on workplaces(org_id);
create trigger trg_workplaces_updated before update on workplaces for each row execute function touch_updated_at();

create table workplace_managers (
  workplace_id uuid references workplaces(id) on delete cascade,
  user_id uuid references profiles(id) on delete cascade,
  primary key (workplace_id, user_id)
);

create table member_details (
  user_id uuid primary key references profiles(id) on delete cascade,
  org_id uuid not null references organizations(id),
  hours_per_day numeric(4,2),
  hours_per_week numeric(5,2),
  notes text,
  updated_at timestamptz not null default now()
);
create trigger trg_member_details_updated before update on member_details for each row execute function touch_updated_at();

create table workplace_members (
  workplace_id uuid references workplaces(id) on delete cascade,
  user_id uuid references profiles(id) on delete cascade,
  active boolean not null default true,
  primary key (workplace_id, user_id)
);

create table member_pay_rates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  user_id uuid not null references profiles(id) on delete cascade,
  workplace_id uuid references workplaces(id),
  hourly_rate numeric(10,2) not null check (hourly_rate >= 0),
  effective_from date not null,
  effective_to date,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);
create index idx_member_pay_rates on member_pay_rates(user_id, effective_from desc);

create table billing_rates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  workplace_id uuid not null references workplaces(id) on delete cascade,
  user_id uuid references profiles(id),
  hourly_rate numeric(10,2) not null check (hourly_rate >= 0),
  effective_from date not null,
  effective_to date,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);
create index idx_billing_rates on billing_rates(workplace_id, user_id, effective_from desc);

create table groups (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  workplace_id uuid references workplaces(id),
  name text not null,
  color text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_groups_updated before update on groups for each row execute function touch_updated_at();

create table group_members (
  group_id uuid references groups(id) on delete cascade,
  user_id uuid references profiles(id) on delete cascade,
  primary key (group_id, user_id)
);

create table roster_templates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  workplace_id uuid not null references workplaces(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  weekday smallint check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null,
  break_minutes int not null default 0,
  effective_from date not null default current_date,
  effective_to date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_roster_templates_updated before update on roster_templates for each row execute function touch_updated_at();

create table shifts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  workplace_id uuid not null references workplaces(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  template_id uuid references roster_templates(id) on delete set null,
  shift_date date not null,
  start_at timestamptz not null,
  end_at timestamptz not null check (end_at > start_at),
  break_minutes int not null default 0,
  source shift_source not null default 'template',
  status shift_status not null default 'scheduled',
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (user_id, workplace_id, shift_date, template_id)
);
create index idx_shifts_wp_date on shifts(workplace_id, shift_date);
create index idx_shifts_user_start on shifts(user_id, start_at);
alter table shifts add constraint no_overlap exclude using gist (
  user_id with =, tstzrange(start_at, end_at) with &&
) where (status <> 'cancelled' and deleted_at is null);
create trigger trg_shifts_updated before update on shifts for each row execute function touch_updated_at();

create table attendance (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null unique,
  org_id uuid not null references organizations(id),
  workplace_id uuid not null references workplaces(id),
  user_id uuid not null references profiles(id),
  shift_id uuid references shifts(id),
  check_in_at timestamptz not null,
  check_in_device_at timestamptz,
  check_in_received_at timestamptz not null default now(),
  check_in_method checkin_method not null,
  check_in_location geography(Point,4326),
  check_in_accuracy_m numeric,
  check_in_distance_m numeric,
  check_in_photo_path text,
  check_out_at timestamptz,
  check_out_device_at timestamptz,
  check_out_received_at timestamptz,
  check_out_method checkin_method,
  check_out_location geography(Point,4326),
  check_out_accuracy_m numeric,
  check_out_distance_m numeric,
  check_out_photo_path text,
  late_minutes int not null default 0,
  break_minutes int not null default 0,
  worked_minutes int generated always as (
    case when check_out_at is null then null
    else greatest(0, (extract(epoch from (check_out_at - check_in_at))/60)::int - break_minutes) end
  ) stored,
  offline_captured boolean not null default false,
  device_info jsonb,
  status attendance_status not null default 'open',
  flag_reason text,
  reviewed_by uuid references profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_attendance_wp on attendance(workplace_id, check_in_at);
create index idx_attendance_user on attendance(user_id, check_in_at);
create unique index one_open_attendance on attendance(user_id) where check_out_at is null and status in ('open','flagged');
create trigger trg_attendance_updated before update on attendance for each row execute function touch_updated_at();

create table attendance_edits (
  id bigserial primary key,
  attendance_id uuid references attendance(id) on delete cascade,
  edited_by uuid references profiles(id),
  before jsonb,
  after jsonb,
  reason text not null,
  created_at timestamptz not null default now()
);

create table tasks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  workplace_id uuid not null references workplaces(id) on delete cascade,
  assignee_id uuid references profiles(id),
  task_date date not null,
  title text not null,
  description text,
  status task_status not null default 'todo',
  position double precision not null default 0,
  due_time time,
  created_by uuid references profiles(id),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index idx_tasks_wp_date on tasks(workplace_id, task_date, status, position);
create trigger trg_tasks_updated before update on tasks for each row execute function touch_updated_at();

create table notifications (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  sender_id uuid references profiles(id),
  kind text not null default 'message',
  title text not null,
  body text not null,
  priority notif_priority not null default 'normal',
  audience audience_type not null,
  audience_ref uuid,
  deep_link text,
  send_email boolean not null default false,
  scheduled_at timestamptz,
  status notif_status not null default 'scheduled',
  sent_at timestamptz,
  error text,
  created_at timestamptz not null default now()
);
create index idx_notifications_sched on notifications(status, scheduled_at);

create table notification_recipients (
  notification_id uuid references notifications(id) on delete cascade,
  user_id uuid references profiles(id) on delete cascade,
  push_status text,
  email_status text,
  delivered_at timestamptz,
  read_at timestamptz,
  acknowledged_at timestamptz,
  primary key (notification_id, user_id)
);
create index idx_notif_recip_user on notification_recipients(user_id, read_at);

create table push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  token text not null unique,
  platform text,
  user_agent text,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table notification_prefs (
  user_id uuid primary key references profiles(id) on delete cascade,
  shift_reminder_minutes int default 30,
  late_alerts boolean default true,
  email_copies boolean default false,
  quiet_hours jsonb
);

create table sent_alerts (
  shift_id uuid references shifts(id) on delete cascade,
  alert_type text not null,
  sent_at timestamptz not null default now(),
  primary key (shift_id, alert_type)
);

create table email_log (
  id bigserial primary key,
  org_id uuid references organizations(id),
  recipients text[] not null,
  subject text not null,
  status text not null,
  message_id text,
  error text,
  created_at timestamptz not null default now()
);

create table pay_runs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  period_start date not null,
  period_end date not null,
  status pay_run_status not null default 'draft',
  created_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_pay_runs_updated before update on pay_runs for each row execute function touch_updated_at();

create table pay_items (
  id uuid primary key default gen_random_uuid(),
  pay_run_id uuid not null references pay_runs(id) on delete cascade,
  org_id uuid not null references organizations(id),
  user_id uuid not null references profiles(id),
  minutes_worked int not null,
  late_minutes int not null default 0,
  breakdown jsonb not null,
  gross numeric(12,2) not null,
  late_deduction numeric(12,2) not null default 0,
  adjustment numeric(12,2) not null default 0,
  adjustment_reason text,
  net numeric(12,2) generated always as (gross - late_deduction + adjustment) stored,
  status pay_status not null default 'unpaid',
  pay_date date,
  paid_at timestamptz,
  payment_method text,
  payment_ref text,
  updated_at timestamptz not null default now(),
  unique (pay_run_id, user_id)
);
create trigger trg_pay_items_updated before update on pay_items for each row execute function touch_updated_at();

create table report_schedules (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  workplace_id uuid references workplaces(id),
  cadence report_cadence not null,
  send_at_local time not null default '08:00',
  weekday smallint,
  formats report_format[] not null default '{pdf,xlsx}',
  include_money boolean not null default false,
  recipients text[] not null,
  last_sent_at timestamptz,
  active boolean not null default true
);

create table audit_log (
  id bigserial primary key,
  org_id uuid,
  actor_id uuid,
  action text not null,
  entity text,
  entity_id uuid,
  data jsonb,
  created_at timestamptz not null default now()
);

create table login_attempts (
  id bigserial primary key,
  phone_e164 text,
  ip inet,
  success boolean,
  created_at timestamptz not null default now()
);
create index idx_login_attempts_phone on login_attempts(phone_e164, created_at desc);
create index idx_login_attempts_ip on login_attempts(ip, created_at desc);
