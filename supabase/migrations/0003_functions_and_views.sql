-- ShiftPilot 0003: Views, Earnings RPC & Shift Generator

create or replace view v_attendance_hours with (security_invoker = true) as
select
  a.id,
  a.workplace_id,
  w.name as workplace_name,
  a.user_id,
  p.full_name,
  (a.check_in_at at time zone w.timezone)::date as local_date,
  a.check_in_at,
  a.check_out_at,
  a.worked_minutes,
  a.late_minutes,
  a.status,
  a.check_in_method
from attendance a
join workplaces w on w.id = a.workplace_id
join profiles p on p.id = a.user_id;

create or replace view v_daily_workplace_totals with (security_invoker = true) as
select
  workplace_id,
  local_date,
  count(distinct user_id) as members,
  sum(worked_minutes) as total_minutes,
  sum(late_minutes) as total_late_minutes
from v_attendance_hours
group by workplace_id, local_date;

-- Member's own earnings (strictly no billing data)
create or replace function my_earnings(p_from date, p_to date)
returns table(local_date date, workplace_name text, worked_minutes int, rate numeric, amount numeric)
language sql stable security definer set search_path = public as $$
  select
    v.local_date,
    v.workplace_name,
    v.worked_minutes,
    r.hourly_rate,
    round(coalesce(v.worked_minutes, 0) / 60.0 * r.hourly_rate, 2)
  from v_attendance_hours v
  cross join lateral (
    select hourly_rate
    from member_pay_rates m
    where m.user_id = auth.uid()
      and (m.workplace_id = v.workplace_id or m.workplace_id is null)
      and m.effective_from <= v.local_date
      and (m.effective_to is null or m.effective_to >= v.local_date)
    order by m.workplace_id nulls last, m.effective_from desc
    limit 1
  ) r
  where v.user_id = auth.uid()
    and v.local_date between p_from and p_to;
$$;
revoke all on function my_earnings(date, date) from public;
grant execute on function my_earnings(date, date) to authenticated;

-- Generates shifts for [p_from, p_to] from active templates
create or replace function generate_shifts(p_from date, p_to date) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into shifts (org_id, workplace_id, user_id, template_id, shift_date, start_at, end_at, break_minutes, source)
  select
    t.org_id,
    t.workplace_id,
    t.user_id,
    t.id,
    d::date,
    (d::date + t.start_time) at time zone w.timezone,
    (case when t.end_time <= t.start_time then d::date + 1 else d::date end + t.end_time) at time zone w.timezone,
    t.break_minutes,
    'template'
  from roster_templates t
  join workplaces w on w.id = t.workplace_id and w.archived_at is null
  cross join generate_series(p_from, p_to, interval '1 day') d
  where d::date >= t.effective_from
    and (t.effective_to is null or d::date <= t.effective_to)
    and (t.weekday is null or t.weekday = extract(isodow from d)::int - 1)
  on conflict (user_id, workplace_id, shift_date, template_id) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
