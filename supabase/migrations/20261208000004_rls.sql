-- RAKSHA Row Level Security. RLS is enabled on EVERY table; tables with no policy deny all
-- direct API access and are reachable only through SECURITY DEFINER functions.

create table public.app_config (
  key text primary key,
  value text not null,
  is_public boolean not null default true,
  updated_at timestamptz not null default now()
);
insert into public.app_config(key, value, is_public) values
  ('site_url', 'http://localhost:3000', true),
  ('telegram_bot_username', '', true),
  ('demo_mode', 'false', true),
  ('email_enabled', 'false', true),
  ('sms_gateway_enabled', 'false', true),
  ('demo_ack_timeout_s', '30', true)
on conflict do nothing;

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
  end loop;
end $$;

-- Identity
create policy profiles_own_select on public.profiles for select to authenticated using (user_id = auth.uid());
create policy profiles_own_update on public.profiles for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy preferences_own_select on public.preferences for select to authenticated using (user_id = auth.uid());
create policy preferences_own_update on public.preferences for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy roles_own_select on public.user_roles for select to authenticated using (user_id = auth.uid() or public.has_role('admin'));
create policy consents_own_select on public.consents for select to authenticated using (user_id = auth.uid());
create policy consents_own_insert on public.consents for insert to authenticated with check (user_id = auth.uid() and withdrawn_at is null);
create policy consents_own_update on public.consents for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy push_own_select on public.push_subscriptions for select to authenticated using (user_id = auth.uid());
create policy push_own_insert on public.push_subscriptions for insert to authenticated with check (user_id = auth.uid() and contact_id is null);
create policy push_own_delete on public.push_subscriptions for delete to authenticated using (user_id = auth.uid());
create policy audit_admin_select on public.audit_log for select to authenticated using (public.has_role('admin'));

-- Contacts (invites and channels via RPC only)
create policy contacts_own_select on public.trusted_contacts for select to authenticated using (user_id = auth.uid());
create policy contacts_own_update on public.trusted_contacts for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy contacts_own_delete on public.trusted_contacts for delete to authenticated using (user_id = auth.uid());
-- Contacts may not self-verify: status / verified_at / telegram_chat_id are changed only by RPCs.
revoke update on public.trusted_contacts from authenticated, anon;
grant update (name, relationship, language, priority, tier, phone_e164, email) on public.trusted_contacts to authenticated;
create policy contact_channels_own_select on public.contact_channels for select to authenticated
  using (exists (select 1 from public.trusted_contacts c where c.id = contact_id and c.user_id = auth.uid()));

-- Sharing and journeys (incidents, notifications, events, acks, cards: RPC only, see duress design)
create policy shares_own_select on public.share_sessions for select to authenticated using (user_id = auth.uid());
create policy share_recipients_own_select on public.share_recipients for select to authenticated
  using (exists (select 1 from public.share_sessions s where s.id = session_id and s.user_id = auth.uid()));
create policy locations_own_select on public.location_points for select to authenticated using (user_id = auth.uid());
create policy locations_own_delete on public.location_points for delete to authenticated using (user_id = auth.uid());
create policy journeys_own_select on public.journeys for select to authenticated using (user_id = auth.uid());
create policy journey_contacts_own_select on public.journey_contacts for select to authenticated
  using (exists (select 1 from public.journeys j where j.id = journey_id and j.user_id = auth.uid()));
create policy templates_select on public.message_templates for select to authenticated using (user_id is null or user_id = auth.uid());
create policy templates_own_write on public.message_templates for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy messages_own_select on public.messages for select to authenticated using (user_id = auth.uid());
create policy heartbeats_admin on public.job_heartbeats for select to authenticated using (public.has_role('admin'));

-- Places and community
create policy places_public_select on public.places for select to anon, authenticated
  using (hidden = false or owner_user_id = auth.uid() or public.has_role('moderator') or public.has_role('admin'));
create policy place_apps_own_select on public.place_applications for select to authenticated
  using (applicant_user_id = auth.uid() or public.has_role('moderator') or public.has_role('admin'));
create policy place_verifications_public on public.place_verifications for select to anon, authenticated using (true);
create policy moderation_actions_select on public.moderation_actions for select to authenticated
  using (public.has_role('moderator') or public.has_role('admin'));
create policy org_public_select on public.organisations for select to anon, authenticated using (true);
revoke select on public.organisations from anon, authenticated;
grant select (id, name, kind, verified_method, verified_at, website, phone, services, created_at) on public.organisations to anon, authenticated;
create policy org_members_own_select on public.organisation_members for select to authenticated using (user_id = auth.uid());
create policy org_members_own_delete on public.organisation_members for delete to authenticated using (user_id = auth.uid());
create policy help_points_public on public.help_points for select to anon, authenticated using (true);
create policy numbers_public on public.emergency_numbers for select to anon, authenticated using (true);
create policy numbers_admin on public.emergency_numbers for all to authenticated using (public.has_role('admin')) with check (public.has_role('admin'));
create policy articles_public on public.articles for select to anon, authenticated using (published or public.has_role('admin'));
create policy articles_admin on public.articles for all to authenticated using (public.has_role('admin')) with check (public.has_role('admin'));
create policy config_public on public.app_config for select to anon, authenticated using (is_public or public.has_role('admin'));
create policy config_admin on public.app_config for all to authenticated using (public.has_role('admin')) with check (public.has_role('admin'));

-- Defence in depth: anon may only read the public directory tables.
revoke insert, update, delete on all tables in schema public from anon;
