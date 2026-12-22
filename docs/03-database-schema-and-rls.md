# 03 — Database Schema & Row Level Security (Supabase Postgres)

All tables live in `public` unless noted. Every table has `created_at timestamptz default now()` and, where mutable, `updated_at` maintained by a trigger. That `updated_at` also drives delta sync (see 05). Soft delete uses `archived_at` / `deleted_at`, so offline clients can learn about deletions.

## 1. Extensions

```sql
create extension if not exists postgis;
create extension if not exists pg_cron;
create extension if not exists pg_net;
create extension if not exists pgcrypto;
create extension if not exists btree_gist;   -- overlap exclusion on shifts
```

## 2. Enums

```sql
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
```

## 3. Core tables

```sql
-- Tenancy
create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  currency char(3) not null default 'GBP',
  default_timezone text not null default 'Europe/London',
  late_grace_minutes int not null default 5,
  late_rule jsonb not null default '{"type":"per_minute"}',   -- see 10
  photo_retention_days int not null default 90,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One row per auth user
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  org_id uuid not null references organizations(id),
  role user_role not null,
  full_name text not null,
  phone_e164 text not null unique,          -- +447700900123
  email text,                               -- real email for SMTP (optional)
  avatar_path text,
  timezone text,                            -- last detected device tz
  theme theme_pref not null default 'system',
  must_change_pin boolean not null default true,
  is_active boolean not null default true,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on profiles(org_id, role);

-- PIN secrets: NO client access at all (no RLS policies = deny); service role only
create table pin_credentials (
  user_id uuid primary key references profiles(id) on delete cascade,
  pin_hash text not null,                   -- argon2id(pepper || pin)
  failed_attempts int not null default 0,
  locked_until timestamptz,
  lock_count int not null default 0,        -- escalating lockouts
  changed_at timestamptz not null default now()
);

-- Workplaces / companies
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
  color text default '#004aad',             -- for roster chips
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on workplaces using gist(location);
create index on workplaces(org_id);

-- Which managers manage which workplaces (many-to-many)
create table workplace_managers (
  workplace_id uuid references workplaces(id) on delete cascade,
  user_id uuid references profiles(id) on delete cascade,
  primary key (workplace_id, user_id)
);

-- Team member employment details
create table member_details (
  user_id uuid primary key references profiles(id) on delete cascade,
  org_id uuid not null references organizations(id),
  hours_per_day numeric(4,2),
  hours_per_week numeric(5,2),
  notes text,
  updated_at timestamptz not null default now()
);

-- Member ↔ workplace assignment
create table workplace_members (
  workplace_id uuid references workplaces(id) on delete cascade,
  user_id uuid references profiles(id) on delete cascade,
  active boolean not null default true,
  primary key (workplace_id, user_id)
);

-- 💷 PAY RATE (supervisor-only). Effective-dated.
create table member_pay_rates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  user_id uuid not null references profiles(id) on delete cascade,
  workplace_id uuid references workplaces(id),   -- null = default for all workplaces
  hourly_rate numeric(10,2) not null check (hourly_rate >= 0),
  effective_from date not null,
  effective_to date,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);
create index on member_pay_rates(user_id, effective_from desc);

-- 💷 BILLING RATE (supervisor-only). What management pays you.
create table billing_rates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  workplace_id uuid not null references workplaces(id) on delete cascade,
  user_id uuid references profiles(id),          -- null = workplace default
  hourly_rate numeric(10,2) not null check (hourly_rate >= 0),
  effective_from date not null,
  effective_to date,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);
create index on billing_rates(workplace_id, user_id, effective_from desc);

-- Groups ("specific team")
create table groups (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  workplace_id uuid references workplaces(id),   -- null = cross-workplace group
  name text not null,
  color text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table group_members (
  group_id uuid references groups(id) on delete cascade,
  user_id uuid references profiles(id) on delete cascade,
  primary key (group_id, user_id)
);
```

## 4. Roster, attendance, tasks

```sql
-- Recurring pattern. weekday null = applies to every day; 0=Mon … 6=Sun (ISO-1)
create table roster_templates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  workplace_id uuid not null references workplaces(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  weekday smallint check (weekday between 0 and 6),
  start_time time not null,                  -- workplace-local
  end_time time not null,                    -- may be < start_time => overnight
  break_minutes int not null default 0,
  effective_from date not null default current_date,
  effective_to date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Concrete shifts (generated 21 days ahead nightly; overrides edit in place)
create table shifts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  workplace_id uuid not null references workplaces(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  template_id uuid references roster_templates(id) on delete set null,
  shift_date date not null,                  -- workplace-local date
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
create index on shifts(workplace_id, shift_date);
create index on shifts(user_id, start_at);
-- prevent overlapping active shifts for the same member
alter table shifts add constraint no_overlap exclude using gist (
  user_id with =, tstzrange(start_at, end_at) with &&
) where (status <> 'cancelled' and deleted_at is null);

create table attendance (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null unique,            -- idempotency key from device
  org_id uuid not null references organizations(id),
  workplace_id uuid not null references workplaces(id),
  user_id uuid not null references profiles(id),
  shift_id uuid references shifts(id),
  -- check-in
  check_in_at timestamptz not null,          -- trusted time (server or validated device time)
  check_in_device_at timestamptz,
  check_in_received_at timestamptz not null default now(),
  check_in_method checkin_method not null,
  check_in_location geography(Point,4326),
  check_in_accuracy_m numeric,
  check_in_distance_m numeric,
  check_in_photo_path text,
  -- check-out
  check_out_at timestamptz,
  check_out_device_at timestamptz,
  check_out_received_at timestamptz,
  check_out_method checkin_method,
  check_out_location geography(Point,4326),
  check_out_accuracy_m numeric,
  check_out_distance_m numeric,
  check_out_photo_path text,
  -- derived
  late_minutes int not null default 0,
  break_minutes int not null default 0,
  worked_minutes int generated always as (
    case when check_out_at is null then null
    else greatest(0, (extract(epoch from (check_out_at - check_in_at))/60)::int - break_minutes) end
  ) stored,
  offline_captured boolean not null default false,
  device_info jsonb,                         -- ua, platform, app version
  status attendance_status not null default 'open',
  flag_reason text,
  reviewed_by uuid references profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on attendance(workplace_id, check_in_at);
create index on attendance(user_id, check_in_at);
create unique index one_open_attendance on attendance(user_id) where check_out_at is null and status in ('open','flagged');

-- Every manual change to attendance is logged
create table attendance_edits (
  id bigserial primary key,
  attendance_id uuid references attendance(id) on delete cascade,
  edited_by uuid references profiles(id),
  before jsonb, after jsonb, reason text not null,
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
  position double precision not null default 0,   -- fractional ordering for DnD
  due_time time,
  created_by uuid references profiles(id),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index on tasks(workplace_id, task_date, status, position);
```

## 5. Notifications & push

```sql
create table notifications (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  sender_id uuid references profiles(id),      -- null = system (late alerts)
  kind text not null default 'message',        -- message | late_alert | shift_reminder | pay_update | system
  title text not null,
  body text not null,
  priority notif_priority not null default 'normal',
  audience audience_type not null,
  audience_ref uuid,                           -- user/group/workplace id
  deep_link text,                              -- e.g. /roster?date=2026-12-21
  send_email boolean not null default false,
  scheduled_at timestamptz,                    -- null = now
  status notif_status not null default 'scheduled',
  sent_at timestamptz,
  error text,
  created_at timestamptz not null default now()
);
create index on notifications(status, scheduled_at);

create table notification_recipients (
  notification_id uuid references notifications(id) on delete cascade,
  user_id uuid references profiles(id) on delete cascade,
  push_status text,                            -- sent | failed | no_token
  email_status text,
  delivered_at timestamptz,
  read_at timestamptz,
  acknowledged_at timestamptz,
  primary key (notification_id, user_id)
);
create index on notification_recipients(user_id, read_at);

create table push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  token text not null unique,
  platform text,                               -- android | ios | desktop
  user_agent text,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table notification_prefs (
  user_id uuid primary key references profiles(id) on delete cascade,
  shift_reminder_minutes int default 30,
  late_alerts boolean default true,
  email_copies boolean default false,
  quiet_hours jsonb                             -- {"from":"22:00","to":"07:00"}
);
```

## 6. Payroll & reports

```sql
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

create table pay_items (
  id uuid primary key default gen_random_uuid(),
  pay_run_id uuid not null references pay_runs(id) on delete cascade,
  org_id uuid not null references organizations(id),
  user_id uuid not null references profiles(id),
  minutes_worked int not null,
  late_minutes int not null default 0,
  breakdown jsonb not null,                    -- per workplace/rate segments
  gross numeric(12,2) not null,
  late_deduction numeric(12,2) not null default 0,
  adjustment numeric(12,2) not null default 0,
  adjustment_reason text,
  net numeric(12,2) generated always as (gross - late_deduction + adjustment) stored,
  status pay_status not null default 'unpaid',
  pay_date date,                               -- when scheduled
  paid_at timestamptz,
  payment_method text,
  payment_ref text,
  updated_at timestamptz not null default now(),
  unique (pay_run_id, user_id)
);

create table report_schedules (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  workplace_id uuid references workplaces(id),  -- null = all
  cadence report_cadence not null,
  send_at_local time not null default '08:00',
  weekday smallint,                             -- for weekly
  formats report_format[] not null default '{pdf,xlsx}',
  include_money boolean not null default false, -- only allowed if all recipients are supervisors
  recipients text[] not null,
  last_sent_at timestamptz,
  active boolean not null default true
);

create table audit_log (
  id bigserial primary key,
  org_id uuid, actor_id uuid, action text not null,
  entity text, entity_id uuid, data jsonb,
  created_at timestamptz not null default now()
);

create table login_attempts (                  -- rate limiting (service role only)
  id bigserial primary key,
  phone_e164 text, ip inet, success boolean,
  created_at timestamptz not null default now()
);
create index on login_attempts(phone_e164, created_at desc);
create index on login_attempts(ip, created_at desc);
```

## 7. Helper functions (used by RLS)

```sql
create or replace function auth_org() returns uuid
language sql stable security definer set search_path = public as $$
  select org_id from profiles where id = auth.uid()
$$;

create or replace function auth_role() returns user_role
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid()
$$;

create or replace function is_supervisor() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles where id = auth.uid() and role = 'supervisor' and is_active)
$$;

create or replace function managed_workplace_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select workplace_id from workplace_managers where user_id = auth.uid()
$$;

create or replace function my_workplace_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select workplace_id from workplace_members where user_id = auth.uid() and active
$$;
```

> Performance tip: put `role` and `org_id` in the JWT with a **Custom Access Token Hook** and read `auth.jwt()->>'user_role'` instead of a table lookup. Keep these functions as the fallback.

## 8. RLS policies

Enable RLS on **every** table: `alter table X enable row level security;`

```sql
-- PROFILES
create policy prof_select on profiles for select using (
  org_id = auth_org() and (
    is_supervisor()
    or id = auth.uid()
    or (auth_role() = 'workplace_manager' and id in (
          select user_id from workplace_members where workplace_id in (select managed_workplace_ids())
          union select user_id from workplace_managers where workplace_id in (select managed_workplace_ids())))
    or (auth_role() = 'team_member' and role = 'supervisor')   -- so members can see supervisor contact
  ));
create policy prof_update_self on profiles for update using (id = auth.uid())
  with check (id = auth.uid() and role = auth_role() and org_id = auth_org()); -- can't escalate
create policy prof_sup_all on profiles for all using (is_supervisor() and org_id = auth_org());

-- PIN_CREDENTIALS, LOGIN_ATTEMPTS: RLS enabled, NO policies → only service role.

-- WORKPLACES
create policy wp_sup on workplaces for all using (is_supervisor() and org_id = auth_org());
create policy wp_mgr_select on workplaces for select using (id in (select managed_workplace_ids()));
create policy wp_mgr_update on workplaces for update using (id in (select managed_workplace_ids()))
  with check (id in (select managed_workplace_ids()));
  -- column guard: trigger prevents managers changing geofence_radius_m / timezone / org_id
create policy wp_member_select on workplaces for select using (id in (select my_workplace_ids()));

-- 💷 MONEY TABLES: supervisor only. No other policies exist.
create policy pay_rates_sup on member_pay_rates for all using (is_supervisor() and org_id = auth_org());
create policy billing_sup  on billing_rates    for all using (is_supervisor() and org_id = auth_org());
create policy payrun_sup   on pay_runs         for all using (is_supervisor() and org_id = auth_org());
create policy payitem_sup  on pay_items        for all using (is_supervisor() and org_id = auth_org());
-- Member sees own pay items (status/net) — never billing
create policy payitem_member on pay_items for select using (user_id = auth.uid());

-- SHIFTS
create policy sh_sup on shifts for all using (is_supervisor() and org_id = auth_org());
create policy sh_mgr on shifts for select using (workplace_id in (select managed_workplace_ids()));
create policy sh_member on shifts for select using (user_id = auth.uid());

-- ATTENDANCE (inserts go through API route with validation; clients only read)
create policy att_sup on attendance for all using (is_supervisor() and org_id = auth_org());
create policy att_mgr on attendance for select using (workplace_id in (select managed_workplace_ids()));
create policy att_member on attendance for select using (user_id = auth.uid());

-- TASKS
create policy t_sup on tasks for all using (is_supervisor() and org_id = auth_org());
create policy t_mgr on tasks for all using (workplace_id in (select managed_workplace_ids()))
  with check (workplace_id in (select managed_workplace_ids()));
create policy t_member_sel on tasks for select using (assignee_id = auth.uid());
create policy t_member_upd on tasks for update using (assignee_id = auth.uid())
  with check (assignee_id = auth.uid());  -- trigger restricts columns to status/position/completed_at

-- NOTIFICATIONS
create policy n_recipient on notification_recipients for select using (user_id = auth.uid());
create policy n_recipient_upd on notification_recipients for update using (user_id = auth.uid());
create policy n_read on notifications for select using (
  is_supervisor() and org_id = auth_org()
  or sender_id = auth.uid()
  or id in (select notification_id from notification_recipients where user_id = auth.uid()));
-- inserts via /api/notify/send (validates audience scope by role)

-- PUSH TOKENS
create policy pt_self on push_tokens for all using (user_id = auth.uid()) with check (user_id = auth.uid());
```

Column-level guards (triggers):
- `workplaces`: if `auth_role()='workplace_manager'`, raise when `geofence_radius_m`, `timezone`, `org_id` or `archived_at` change.
- `tasks`: if a team member updates, only `status`, `position`, `completed_at` may change.
- `profiles`: non-supervisors can't change `role`, `org_id`, `phone_e164`, `is_active`.

## 9. Money-free views for managers & members

```sql
-- Hours-only, safe for managers. security_invoker so caller's RLS applies.
create view v_attendance_hours with (security_invoker = true) as
select a.id, a.workplace_id, w.name as workplace_name, a.user_id, p.full_name,
       (a.check_in_at at time zone w.timezone)::date as local_date,
       a.check_in_at, a.check_out_at, a.worked_minutes, a.late_minutes, a.status, a.check_in_method
from attendance a
join workplaces w on w.id = a.workplace_id
join profiles p on p.id = a.user_id;

create view v_daily_workplace_totals with (security_invoker = true) as
select workplace_id, local_date, count(distinct user_id) as members,
       sum(worked_minutes) as total_minutes, sum(late_minutes) as total_late_minutes
from v_attendance_hours group by workplace_id, local_date;
```

```sql
-- Member's own earnings (no billing leakage)
create or replace function my_earnings(p_from date, p_to date)
returns table(local_date date, workplace_name text, worked_minutes int, rate numeric, amount numeric)
language sql stable security definer set search_path = public as $$
  select v.local_date, v.workplace_name, v.worked_minutes,
         r.hourly_rate,
         round(coalesce(v.worked_minutes,0) / 60.0 * r.hourly_rate, 2)
  from v_attendance_hours v
  cross join lateral (
    select hourly_rate from member_pay_rates m
    where m.user_id = auth.uid()
      and (m.workplace_id = v.workplace_id or m.workplace_id is null)
      and m.effective_from <= v.local_date
      and (m.effective_to is null or m.effective_to >= v.local_date)
    order by m.workplace_id nulls last, m.effective_from desc limit 1) r
  where v.user_id = auth.uid() and v.local_date between p_from and p_to;
$$;
revoke all on function my_earnings from public;
grant execute on function my_earnings to authenticated;
```

Supervisor-only money view (`v_margin_daily`: hours × pay rate vs hours × billing rate) is queried **only from server routes** with the service role, after checking `is_supervisor()`.

## 10. Shift generation function

```sql
-- Generates shifts for [p_from, p_to] from active templates; skips dates that already have a shift for that template.
create or replace function generate_shifts(p_from date, p_to date) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into shifts (org_id, workplace_id, user_id, template_id, shift_date, start_at, end_at, break_minutes, source)
  select t.org_id, t.workplace_id, t.user_id, t.id, d::date,
         (d::date + t.start_time) at time zone w.timezone,
         (case when t.end_time <= t.start_time then d::date + 1 else d::date end + t.end_time) at time zone w.timezone,
         t.break_minutes, 'template'
  from roster_templates t
  join workplaces w on w.id = t.workplace_id and w.archived_at is null
  cross join generate_series(p_from, p_to, interval '1 day') d
  where d::date >= t.effective_from and (t.effective_to is null or d::date <= t.effective_to)
    and (t.weekday is null or t.weekday = extract(isodow from d)::int - 1)
  on conflict (user_id, workplace_id, shift_date, template_id) do nothing;
  get diagnostics n = row_count; return n;
end $$;
```

`(date + time) AT TIME ZONE 'Europe/London'` turns a workplace-local wall time into the correct UTC instant, including across BST/GMT changes.

## 11. Storage buckets

| Bucket | Public | Path | Policy |
|---|---|---|---|
| `avatars` | no (signed URLs) | `{user_id}/avatar.webp` | owner write; org read |
| `checkin-photos` | no | `{org_id}/{workplace_id}/{yyyy-mm}/{attendance_client_id}-{in|out}.webp` | member insert own path; supervisor read all; manager read their workplaces; deleted by retention job |
| `reports` | no | `{org_id}/{report_id}.{pdf|xlsx|csv}` | service role write; supervisor read; 7-day signed links |

## 12. Realtime

Enable publications for `attendance`, `shifts`, `tasks`, `notification_recipients`. Clients subscribe with filters (e.g. `workplace_id=eq.X`). RLS applies to Realtime postgres changes.

## 13. Seed data (dev)

`supabase/seed.sql`: 1 organisation, 1 supervisor (+447700900001 / PIN 1234), 3 workplaces in London/Manchester/Birmingham, 2 managers, 12 members, templates, 2 weeks of attendance with some late and flagged records, 1 pay run.
