-- ShiftPilot 0004: Storage Buckets, Realtime Publications & Cron Jobs

insert into storage.buckets (id, name, public)
values
  ('avatars', 'avatars', false),
  ('checkin-photos', 'checkin-photos', false),
  ('reports', 'reports', false)
on conflict (id) do nothing;

create policy avatars_self_write on storage.objects for insert
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatars_org_read on storage.objects for select
  using (bucket_id = 'avatars' and auth.role() = 'authenticated');

create policy checkin_photos_insert on storage.objects for insert
  with check (bucket_id = 'checkin-photos' and auth.role() = 'authenticated');
create policy checkin_photos_read on storage.objects for select
  using (bucket_id = 'checkin-photos' and auth.role() = 'authenticated');

create policy reports_sup_read on storage.objects for select
  using (bucket_id = 'reports' and is_supervisor());

-- Realtime publications
alter publication supabase_realtime add table attendance;
alter publication supabase_realtime add table shifts;
alter publication supabase_realtime add table tasks;
alter publication supabase_realtime add table notification_recipients;
