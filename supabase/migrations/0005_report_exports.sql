-- ShiftPilot 0005: Report Exports, Public Share Tokens & History

create table if not exists report_exports (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  created_by uuid references profiles(id),
  scope text not null check (scope in ('team','group','workplace','all')),
  scope_ref_id uuid,
  scope_name text not null,
  period_type text not null check (period_type in ('day','week','month','custom')),
  date_from date not null,
  date_to date not null,
  format report_format not null,
  include_money boolean not null default false,
  delivery_mode text not null check (delivery_mode in ('download','email','public_link')),
  recipient_email text,
  public_token text unique,
  status text not null default 'ready',
  progress int not null default 100,
  row_count int not null default 0,
  total_minutes int not null default 0,
  payload_rows jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_report_exports_org on report_exports(org_id, created_at desc);
create index if not exists idx_report_exports_token on report_exports(public_token);

alter table report_exports enable row level security;

create policy re_sup on report_exports for all using (is_supervisor() and org_id = auth_org());
create policy re_mgr_select on report_exports for select using (
  auth_role() = 'workplace_manager'
  and org_id = auth_org()
  and include_money = false
);
