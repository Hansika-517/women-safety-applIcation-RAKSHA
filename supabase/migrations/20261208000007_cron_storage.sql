-- RAKSHA scheduling: pg_cron every 15 s runs the SQL tick (escalation, journeys, expiry) and pokes
-- the `dispatch` Edge Function through pg_net, which sends whatever is due. Daily retention job.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Set per environment (see README): functions base URL and the shared dispatch secret.
insert into private.app_secrets(key, value) values
  ('functions_url', ''),
  ('dispatch_secret', encode(extensions.gen_random_bytes(24), 'hex'))
on conflict do nothing;

create or replace function private.poke_dispatch() returns void
language plpgsql security definer set search_path = '' as $$
declare url text := private.secret('functions_url');
begin
  if coalesce(url, '') = '' then return; end if;
  perform net.http_post(
    url := url || '/dispatch',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-dispatch-secret', private.secret('dispatch_secret')),
    body := '{"source":"cron"}'::jsonb,
    timeout_milliseconds := 5000);
end $$;

select cron.schedule('raksha-tick', '15 seconds', $$ select public.dispatch_tick(); select private.poke_dispatch(); $$);
select cron.schedule('raksha-retention', '17 3 * * *', $$ select public.retention_run(); $$);

-- Issue report photos: private bucket, JPEG/WebP only, 2 MB, each user writes only to her own folder.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('issue-photos', 'issue-photos', false, 2097152, array['image/jpeg','image/webp'])
on conflict (id) do nothing;

create policy issue_photos_own_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'issue-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy issue_photos_own_read on storage.objects for select to authenticated
  using (bucket_id = 'issue-photos' and ((storage.foldername(name))[1] = auth.uid()::text
         or public.has_role('moderator') or public.has_role('admin')));
