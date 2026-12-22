-- ShiftPilot 0002: RLS Helpers, Policies & Column-Level Guards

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

-- Enable RLS on ALL tables
alter table organizations enable row level security;
alter table profiles enable row level security;
alter table pin_credentials enable row level security;
alter table workplaces enable row level security;
alter table workplace_managers enable row level security;
alter table member_details enable row level security;
alter table workplace_members enable row level security;
alter table member_pay_rates enable row level security;
alter table billing_rates enable row level security;
alter table groups enable row level security;
alter table group_members enable row level security;
alter table roster_templates enable row level security;
alter table shifts enable row level security;
alter table attendance enable row level security;
alter table attendance_edits enable row level security;
alter table tasks enable row level security;
alter table notifications enable row level security;
alter table notification_recipients enable row level security;
alter table push_tokens enable row level security;
alter table notification_prefs enable row level security;
alter table sent_alerts enable row level security;
alter table email_log enable row level security;
alter table pay_runs enable row level security;
alter table pay_items enable row level security;
alter table report_schedules enable row level security;
alter table audit_log enable row level security;
alter table login_attempts enable row level security;

-- ORGANIZATIONS
create policy org_select on organizations for select using (id = auth_org());
create policy org_sup_update on organizations for update using (is_supervisor() and id = auth_org());

-- PROFILES
create policy prof_select on profiles for select using (
  org_id = auth_org() and (
    is_supervisor()
    or id = auth.uid()
    or (auth_role() = 'workplace_manager' and id in (
      select user_id from workplace_members where workplace_id in (select managed_workplace_ids())
      union
      select user_id from workplace_managers where workplace_id in (select managed_workplace_ids())
    ))
    or (auth_role() = 'team_member' and role = 'supervisor')
  )
);
create policy prof_update_self on profiles for update using (id = auth.uid())
  with check (id = auth.uid() and role = auth_role() and org_id = auth_org());
create policy prof_sup_all on profiles for all using (is_supervisor() and org_id = auth_org());

-- WORKPLACES
create policy wp_sup on workplaces for all using (is_supervisor() and org_id = auth_org());
create policy wp_mgr_select on workplaces for select using (id in (select managed_workplace_ids()));
create policy wp_mgr_update on workplaces for update using (id in (select managed_workplace_ids()))
  with check (id in (select managed_workplace_ids()));
create policy wp_member_select on workplaces for select using (id in (select my_workplace_ids()));

-- WORKPLACE MANAGERS & MEMBERS & DETAILS & GROUPS
create policy wm_sup on workplace_managers for all using (is_supervisor());
create policy wm_self on workplace_managers for select using (user_id = auth.uid());

create policy md_sup on member_details for all using (is_supervisor() and org_id = auth_org());
create policy md_self on member_details for select using (user_id = auth.uid());
create policy md_mgr on member_details for select using (
  auth_role() = 'workplace_manager' and user_id in (
    select user_id from workplace_members where workplace_id in (select managed_workplace_ids())
  )
);

create policy wmem_sup on workplace_members for all using (is_supervisor());
create policy wmem_self on workplace_members for select using (user_id = auth.uid());
create policy wmem_mgr on workplace_members for select using (workplace_id in (select managed_workplace_ids()));

create policy grp_sup on groups for all using (is_supervisor() and org_id = auth_org());
create policy grp_mgr on groups for select using (workplace_id in (select managed_workplace_ids()));
create policy gmem_sup on group_members for all using (is_supervisor());
create policy gmem_self on group_members for select using (user_id = auth.uid());

-- MONEY TABLES: Supervisor only (zero access for managers; member sees only own pay_items)
create policy pay_rates_sup on member_pay_rates for all using (is_supervisor() and org_id = auth_org());
create policy billing_sup on billing_rates for all using (is_supervisor() and org_id = auth_org());
create policy payrun_sup on pay_runs for all using (is_supervisor() and org_id = auth_org());
create policy payitem_sup on pay_items for all using (is_supervisor() and org_id = auth_org());
create policy payitem_member on pay_items for select using (user_id = auth.uid());

-- ROSTER TEMPLATES & SHIFTS
create policy rt_sup on roster_templates for all using (is_supervisor() and org_id = auth_org());
create policy rt_mgr on roster_templates for select using (workplace_id in (select managed_workplace_ids()));
create policy rt_member on roster_templates for select using (user_id = auth.uid());

create policy sh_sup on shifts for all using (is_supervisor() and org_id = auth_org());
create policy sh_mgr on shifts for select using (workplace_id in (select managed_workplace_ids()));
create policy sh_member on shifts for select using (user_id = auth.uid());

-- ATTENDANCE
create policy att_sup on attendance for all using (is_supervisor() and org_id = auth_org());
create policy att_mgr on attendance for select using (workplace_id in (select managed_workplace_ids()));
create policy att_member on attendance for select using (user_id = auth.uid());
create policy att_edit_sup on attendance_edits for all using (is_supervisor());

-- TASKS
create policy t_sup on tasks for all using (is_supervisor() and org_id = auth_org());
create policy t_mgr on tasks for all using (workplace_id in (select managed_workplace_ids()))
  with check (workplace_id in (select managed_workplace_ids()));
create policy t_member_sel on tasks for select using (assignee_id = auth.uid());
create policy t_member_upd on tasks for update using (assignee_id = auth.uid())
  with check (assignee_id = auth.uid());

-- NOTIFICATIONS & PUSH
create policy n_recipient on notification_recipients for select using (user_id = auth.uid());
create policy n_recipient_upd on notification_recipients for update using (user_id = auth.uid());
create policy n_read on notifications for select using (
  (is_supervisor() and org_id = auth_org())
  or sender_id = auth.uid()
  or id in (select notification_id from notification_recipients where user_id = auth.uid())
);
create policy pt_self on push_tokens for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy np_self on notification_prefs for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- REPORTS & AUDIT
create policy rs_sup on report_schedules for all using (is_supervisor() and org_id = auth_org());
create policy al_sup on audit_log for select using (is_supervisor() and org_id = auth_org());

-- COLUMN-LEVEL GUARDS
create or replace function guard_workplace_manager_update() returns trigger
language plpgsql as $$
begin
  if auth_role() = 'workplace_manager' then
    if new.geofence_radius_m <> old.geofence_radius_m
       or new.timezone <> old.timezone
       or new.org_id <> old.org_id
       or new.archived_at is distinct from old.archived_at then
      raise exception 'Workplace managers cannot alter geofence radius, timezone, org or archive status';
    end if;
  end if;
  return new;
end $$;
create trigger trg_guard_wp_mgr before update on workplaces for each row execute function guard_workplace_manager_update();

create or replace function guard_member_task_update() returns trigger
language plpgsql as $$
begin
  if auth_role() = 'team_member' then
    if new.title <> old.title
       or new.description is distinct from old.description
       or new.workplace_id <> old.workplace_id
       or new.assignee_id is distinct from old.assignee_id
       or new.task_date <> old.task_date then
      raise exception 'Team members can only update task status, position, and completed_at';
    end if;
  end if;
  return new;
end $$;
create trigger trg_guard_task_member before update on tasks for each row execute function guard_member_task_update();
