-- pgTAP RLS & Rate Privacy Tests
begin;
select plan(6);

-- Test that RLS is enabled on all core public tables
select is(
  (select count(*) from pg_tables where schemaname = 'public' and rowsecurity = false)::int,
  0,
  'All public tables must have RLS enabled'
);

-- Simulate a workplace_manager JWT
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}', true);

select is((select count(*) from member_pay_rates)::int, 0, 'manager cannot read member_pay_rates');
select is((select count(*) from billing_rates)::int, 0, 'manager cannot read billing_rates');
select is((select count(*) from pay_runs)::int, 0, 'manager cannot read pay_runs');
select is((select count(*) from pay_items)::int, 0, 'manager cannot read pay_items');

-- Simulate a team_member JWT
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
select is((select count(*) from billing_rates)::int, 0, 'team member cannot read billing_rates');

select * from finish();
rollback;
