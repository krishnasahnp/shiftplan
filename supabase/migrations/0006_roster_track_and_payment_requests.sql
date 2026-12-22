-- Add dual-track roster support and payment_requests table

alter table if exists shifts
  add column if not exists roster_track text not null default 'manager'
  check (roster_track in ('manager', 'team'));

create table if not exists payment_requests (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  amount numeric(10,2) not null,
  note text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'paid', 'rejected')),
  created_at timestamptz not null default now()
);

create index if not exists idx_payment_requests_org on payment_requests (org_id, created_at desc);

alter table payment_requests enable row level security;

create policy payment_requests_read on payment_requests for select using (
  org_id = auth_org() and (is_supervisor() or user_id = auth.uid())
);
create policy payment_requests_write on payment_requests for insert with check (
  org_id = auth_org() and user_id = auth.uid()
);
create policy payment_requests_sup_update on payment_requests for update using (
  is_supervisor() and org_id = auth_org()
);
