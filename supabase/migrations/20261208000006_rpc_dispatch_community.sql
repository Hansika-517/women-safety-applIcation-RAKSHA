-- RAKSHA: scheduler tick, dispatcher claim/report, places, moderation, campus, admin, account.

-- Scheduler tick (escalation, journeys, expiry). Runs from pg_cron every 15 s and is safe to run
-- concurrently: every row it changes is selected FOR UPDATE SKIP LOCKED.
create or replace function public.dispatch_tick() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare inc public.incidents; j public.journeys; iid uuid; n_esc int := 0; n_j int := 0; t int;
begin
  -- 1. Escalation: no human acknowledged within ack_timeout.
  for inc in select * from public.incidents where status = 'active' and next_escalation_at <= now()
             order by next_escalation_at for update skip locked loop
    update public.incidents set escalation_level = escalation_level + 1,
      next_escalation_at = now() + make_interval(secs => coalesce(private.ack_timeout(user_id, is_test), 180))
      where id = inc.id;
    perform private.log_event(inc.id, 'system', null, 'escalated', jsonb_build_object('level', inc.escalation_level + 1));
    -- Re-notify every verified contact who has not acknowledged, including escalation-only contacts.
    -- Rounds stop after 5; the owner keeps being prompted to call 112 by her screen.
    if inc.escalation_level < 5 then
      perform private.queue_incident(inc.id, 'sos_escalation', inc.escalation_level + 1, 'all_unacked');
    end if;
    n_esc := n_esc + 1;
  end loop;

  -- 2. Journeys past due: prompt her, then after the grace period alert her contacts.
  for j in select * from public.journeys where status = 'active' and due_at <= now() for update skip locked loop
    update public.journeys set status = 'overdue', grace_until = now() + make_interval(secs => grace_s) where id = j.id;
    insert into public.notifications(user_id, kind, channel, journey_id, round)
      select j.user_id, 'journey_prompt', 'push', j.id, 0
      where exists (select 1 from public.push_subscriptions where user_id = j.user_id)
      on conflict do nothing;
    n_j := n_j + 1;
  end loop;
  for j in select * from public.journeys where status = 'overdue' and grace_until <= now() for update skip locked loop
    begin
      iid := private.open_incident(j.user_id, gen_random_uuid(), 'journey', false, null, j.id);
    exception when unique_violation then
      select id into iid from public.incidents where user_id = j.user_id and status in ('active','acknowledged');
    end;
    -- Carry over her last known location from the journey's share session.
    insert into public.location_points(session_id, user_id, captured_at, received_at, point, accuracy_m, battery_pct)
      select (select share_session_id from public.incidents where id = iid), lp.user_id, lp.captured_at, lp.received_at, lp.point, lp.accuracy_m, lp.battery_pct
      from public.location_points lp where lp.session_id = j.share_session_id order by lp.captured_at desc limit 1;
    update public.incidents i set last_point = lp.point, last_accuracy_m = lp.accuracy_m, last_fix_at = lp.captured_at
      from (select * from public.location_points where session_id = j.share_session_id order by captured_at desc limit 1) lp
      where i.id = iid and i.journey_id = j.id;
    update public.journeys set status = 'alerted', incident_id = iid where id = j.id;
    perform private.log_event(iid, 'system', null, 'journey_missed_checkin', jsonb_build_object('due_at', j.due_at));
    perform private.queue_incident(iid, 'journey_overdue', 0, 'immediate');
    n_j := n_j + 1;
  end loop;

  -- 3. Expire manual shares.
  update public.share_sessions set stopped_at = expires_at
    where stopped_at is null and expires_at is not null and expires_at <= now() and purpose = 'manual';
  get diagnostics t = row_count;

  insert into public.job_heartbeats(job, last_run_at, last_result)
    values ('tick', now(), jsonb_build_object('escalated', n_esc, 'journeys', n_j, 'expired', t))
    on conflict (job) do update set last_run_at = excluded.last_run_at, last_result = excluded.last_result;
  return jsonb_build_object('escalated', n_esc, 'journeys', n_j, 'expired_shares', t);
end $$;

-- Claim due notifications for sending. Returns everything the sender needs to compose a message.
create or replace function public.dispatch_claim(p_limit int default 25) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare out jsonb := '[]'; r record; site text := coalesce(private.cfg('site_url'), '');
begin
  for r in
    with due as (
      select id from public.notifications
      where status in ('queued','retry','sending') and next_attempt_at <= now()
        and (locked_until is null or locked_until < now())
      order by (kind in ('sos','sos_escalation','journey_overdue')) desc, next_attempt_at
      limit p_limit for update skip locked)
    update public.notifications n set status = 'sending', locked_until = now() + interval '60 seconds',
      attempts = n.attempts + 1
    from due where n.id = due.id
    returning n.*
  loop
    out := out || jsonb_build_array(jsonb_build_object(
      'id', r.id, 'kind', r.kind, 'channel', r.channel, 'attempt', r.attempts, 'round', r.round, 'is_test', r.is_test,
      'receipt_sig', private.receipt_sig(r.id),
      'link', case when r.share_token_id is null then null else site || '/t/' || private.link_token(r.share_token_id) end,
      'share_token_id', r.share_token_id,
      'owner', (select jsonb_build_object('name', p.display_name, 'phone', p.phone_e164, 'language', p.language)
                from public.profiles p where p.user_id = r.user_id),
      'contact', (select jsonb_build_object('name', c.name, 'language', c.language, 'telegram_chat_id', c.telegram_chat_id,
                  'email', c.email, 'phone', c.phone_e164) from public.trusted_contacts c where c.id = r.contact_id),
      'push_subscriptions', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb)
                from public.push_subscriptions s where (r.contact_id is not null and s.contact_id = r.contact_id)
                   or (r.contact_id is null and s.user_id = r.user_id)),
      'incident', (select jsonb_build_object('duress', i.duress, 'source', i.source, 'started_at', i.started_at,
                  'device_created_at', i.device_created_at, 'escalation_level', i.escalation_level,
                  'has_location', i.last_point is not null, 'last_fix_at', i.last_fix_at)
                from public.incidents i where i.id = r.incident_id),
      'journey', (select jsonb_build_object('destination', j.destination_label, 'due_at', j.due_at)
                from public.journeys j where j.id = r.journey_id),
      'share', (select jsonb_build_object('expires_at', s.expires_at, 'battery_pct', s.last_battery_pct)
                from public.share_sessions s where s.id = r.share_session_id),
      'message', (select jsonb_build_object('body', m.body, 'include_location', m.include_location,
                  'lat', extensions.st_y(m.point::extensions.geometry), 'lng', extensions.st_x(m.point::extensions.geometry))
                from public.messages m where m.id = r.message_id)));
  end loop;
  insert into public.job_heartbeats(job, last_run_at, last_result) values ('dispatch', now(), jsonb_build_object('claimed', jsonb_array_length(out)))
    on conflict (job) do update set last_run_at = excluded.last_run_at, last_result = excluded.last_result;
  return out;
end $$;

-- Record the outcome of one send attempt. Backoff: 15 s, 45 s, 2 min, 5 min; at most 5 attempts.
create or replace function public.dispatch_report(p_notification uuid, p_attempt int, p_result text, p_provider text,
  p_provider_ref text default null, p_error text default null, p_retryable boolean default false, p_dead_subscription uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare n public.notifications; backoff int[] := array[15, 45, 120, 300];
begin
  select * into n from public.notifications where id = p_notification for update;
  if n.id is null then return; end if;
  insert into public.delivery_attempts(notification_id, attempt_no, provider, result, provider_ref, error_code)
    values (n.id, p_attempt, p_provider, p_result, p_provider_ref, left(p_error, 200)) on conflict do nothing;
  if p_dead_subscription is not null then delete from public.push_subscriptions where id = p_dead_subscription; end if;
  if p_result = 'accepted' then
    update public.notifications set status = case when status = 'delivered' then status else 'accepted' end,
      accepted_at = coalesce(accepted_at, now()), locked_until = null, last_error = null where id = n.id;
    if n.contact_id is not null then
      insert into public.contact_channels(contact_id, channel, health, last_ok_at) values (n.contact_id, n.channel, 'ok', now())
        on conflict (contact_id, channel) do update set health = 'ok', last_ok_at = now(), last_error = null;
    end if;
  elsif p_result = 'skipped' then
    update public.notifications set status = 'skipped', locked_until = null, last_error = left(p_error, 200) where id = n.id;
  elsif p_retryable and n.attempts < 5 then
    update public.notifications set status = 'retry', locked_until = null, last_error = left(p_error, 200),
      next_attempt_at = now() + make_interval(secs => backoff[least(n.attempts, 4)]) where id = n.id;
  else
    update public.notifications set status = 'failed', failed_at = now(), locked_until = null, last_error = left(p_error, 200) where id = n.id;
    if n.contact_id is not null then
      insert into public.contact_channels(contact_id, channel, health, last_error) values (n.contact_id, n.channel, 'failing', left(p_error, 200))
        on conflict (contact_id, channel) do update set health = 'failing', last_error = left(p_error, 200);
    end if;
    if n.incident_id is not null then
      perform private.log_event(n.incident_id, 'system', null, 'delivery_failed', jsonb_build_object('channel', n.channel, 'contact_id', n.contact_id));
    end if;
  end if;
end $$;

-- Retention (daily). Raw location points older than each user's retention setting are deleted.
create or replace function public.retention_run() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a int; b int; c int; d int;
begin
  delete from public.location_points lp using public.preferences p
    where p.user_id = lp.user_id and lp.received_at < now() - make_interval(days => p.retention_days);
  get diagnostics a = row_count;
  delete from public.issue_reports where expires_at < now();
  get diagnostics b = row_count;
  delete from public.delivery_attempts where at < now() - interval '90 days';
  get diagnostics c = row_count;
  update public.journeys set destination = null, destination_label = null
    where created_at < now() - interval '30 days' and destination_label is not null;
  delete from public.contact_invites where expires_at < now() - interval '30 days' and accepted_at is null;
  delete from private.rate_counters where window_start < now() - interval '2 days';
  -- Verified places lose their badge when verification expires (six months).
  update public.places set tier = case when source = 'osm' then 'public_listing'::public.place_tier else 'community_suggestion'::public.place_tier end
    where tier in ('verified','partner') and verified_until < now();
  get diagnostics d = row_count;
  insert into public.job_heartbeats(job, last_run_at, last_result) values ('retention', now(),
    jsonb_build_object('location_points', a, 'issues', b, 'attempts', c, 'expired_verifications', d))
    on conflict (job) do update set last_run_at = excluded.last_run_at, last_result = excluded.last_result;
  return jsonb_build_object('location_points', a, 'issues', b, 'attempts', c, 'expired_verifications', d);
end $$;

-- Places (F4, F7, M3) ----------------------------------------------------------------------------
create or replace function public.places_nearby(p_lat double precision, p_lng double precision, p_radius_m int default 5000,
  p_kinds public.place_kind[] default null, p_limit int default 50) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(x order by (x->>'distance_m')::float), '[]'::jsonb) from (
    select jsonb_build_object('id', p.id, 'kind', p.kind, 'name', p.name, 'address', p.address, 'phone', p.phone, 'hours', p.hours,
      'offers', p.offers, 'tier', p.tier, 'source', p.source, 'verified_until', p.verified_until,
      'last_refreshed_at', p.last_refreshed_at,
      'last_verified', (select jsonb_build_object('method', v.method, 'at', v.verified_at) from public.place_verifications v
                        where v.place_id = p.id order by v.verified_at desc limit 1),
      'lat', extensions.st_y(p.point::extensions.geometry), 'lng', extensions.st_x(p.point::extensions.geometry),
      'distance_m', round(extensions.st_distance(p.point, extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography))) as x
    from public.places p
    where p.hidden = false
      and extensions.st_dwithin(p.point, extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography, least(p_radius_m, 50000))
      and (p_kinds is null or p.kind = any(p_kinds))
    order by p.point operator(extensions.<->) extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography
    limit least(p_limit, 200)) q
$$;

create or replace function public.place_apply(p_kind text, p_place_kind public.place_kind, p_name text, p_lat double precision,
  p_lng double precision, p_address text, p_phone text, p_hours text, p_offers text[], p_contact_person text, p_commitment boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid(); aid uuid;
begin
  if not private.rate_ok('apply:' || uid, 86400, 10) then return jsonb_build_object('ok', false, 'reason', 'rate_limited'); end if;
  -- Duplicate detection: an existing visible place with a similar name within 50 m.
  if exists (select 1 from public.places p where extensions.st_dwithin(p.point,
        extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography, 50)
        and lower(p.name) = lower(p_name)) and p_kind = 'community_suggestion' then
    return jsonb_build_object('ok', false, 'reason', 'duplicate');
  end if;
  insert into public.place_applications(applicant_user_id, kind, place_kind, name, lat, lng, address, phone, hours, offers,
    contact_person, commitment_accepted)
  values (uid, p_kind, p_place_kind, p_name, p_lat, p_lng, nullif(p_address,''), nullif(p_phone,''), nullif(p_hours,''),
    coalesce(p_offers, '{}'), nullif(p_contact_person,''), coalesce(p_commitment, false)) returning id into aid;
  return jsonb_build_object('ok', true, 'application_id', aid);
end $$;

create or replace function public.place_report(p_place uuid, p_category text, p_details text, p_serious boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid();
begin
  if not private.rate_ok('report:' || uid, 86400, 20) then return jsonb_build_object('ok', false, 'reason', 'rate_limited'); end if;
  insert into public.place_reports(place_id, reporter_id, category, details, serious)
    values (p_place, uid, p_category, nullif(p_details,''), coalesce(p_serious, false));
  if p_serious then
    update public.places set hidden = true, hidden_reason = 'serious_report_pending_review' where id = p_place and hidden = false;
  end if;
  return jsonb_build_object('ok', true, 'hidden', coalesce(p_serious, false));
end $$;

create or replace function public.issue_report(p_category text, p_lat double precision, p_lng double precision, p_details text, p_photo_path text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid();
begin
  if not private.rate_ok('issue:' || uid, 86400, 10) then return jsonb_build_object('ok', false, 'reason', 'rate_limited'); end if;
  if p_photo_path is not null and p_photo_path not like uid::text || '/%' then raise exception 'RAKSHA_BAD_PHOTO'; end if;
  insert into public.issue_reports(reporter_id, category, approx_point, details, photo_path)
    values (uid, p_category,
      extensions.st_setsrid(extensions.st_makepoint(round(p_lng::numeric, 3)::float, round(p_lat::numeric, 3)::float), 4326)::extensions.geography,
      nullif(p_details,''), p_photo_path);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.my_submissions() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'applications', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'name', name, 'status', status,
        'moderator_note', moderator_note, 'created_at', created_at) order by created_at desc)
        from public.place_applications where applicant_user_id = auth.uid()), '[]'::jsonb),
    'reports', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'place', p.name, 'category', r.category, 'status', r.status,
        'created_at', r.created_at) order by r.created_at desc)
        from public.place_reports r join public.places p on p.id = r.place_id where r.reporter_id = auth.uid()), '[]'::jsonb),
    'issues', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'category', category, 'status', status, 'created_at', created_at,
        'expires_at', expires_at) order by created_at desc) from public.issue_reports where reporter_id = auth.uid()), '[]'::jsonb))
$$;

create or replace function public.issues_nearby(p_lat double precision, p_lng double precision, p_radius_m int default 3000)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'category', i.category, 'details', i.details, 'created_at', i.created_at,
      'lat', extensions.st_y(i.approx_point::extensions.geometry), 'lng', extensions.st_x(i.approx_point::extensions.geometry))), '[]'::jsonb)
  from public.issue_reports i
  where i.status = 'approved' and i.expires_at > now()
    and extensions.st_dwithin(i.approx_point, extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography, least(p_radius_m, 20000))
$$;

-- Moderation (moderators never see reporter identity, personal locations or incidents) -------------------
create or replace function private.require_moderator() returns uuid language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.has_role('moderator') or public.has_role('admin')) then raise exception 'RAKSHA_FORBIDDEN' using errcode = '42501'; end if;
  return auth.uid();
end $$;

create or replace function public.moderation_queue() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_moderator();
  return jsonb_build_object(
    'applications', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'place_kind', a.place_kind, 'name', a.name,
        'lat', a.lat, 'lng', a.lng, 'address', a.address, 'phone', a.phone, 'hours', a.hours, 'offers', a.offers,
        'contact_person', a.contact_person, 'commitment_accepted', a.commitment_accepted, 'status', a.status, 'created_at', a.created_at)
        order by a.created_at) from public.place_applications a where a.status in ('pending','needs_info')), '[]'::jsonb),
    'reports', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'place_id', r.place_id, 'place_name', p.name, 'place_hidden', p.hidden,
        'category', r.category, 'serious', r.serious, 'details', r.details, 'created_at', r.created_at) order by r.serious desc, r.created_at)
        from public.place_reports r join public.places p on p.id = r.place_id where r.status = 'pending'), '[]'::jsonb),
    'issues', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'category', i.category, 'details', i.details, 'photo_path', i.photo_path,
        'lat', extensions.st_y(i.approx_point::extensions.geometry), 'lng', extensions.st_x(i.approx_point::extensions.geometry),
        'created_at', i.created_at) order by i.created_at) from public.issue_reports i where i.status = 'pending'), '[]'::jsonb),
    'expiring', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'tier', p.tier, 'verified_until', p.verified_until)
        order by p.verified_until) from public.places p where p.tier in ('verified','partner') and p.verified_until < now() + interval '30 days'), '[]'::jsonb),
    'hidden_places', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'hidden_reason', p.hidden_reason))
        from public.places p where p.hidden), '[]'::jsonb));
end $$;

-- p_action: approve_verified | approve_partner | approve_community | reject | needs_info
create or replace function public.moderate_application(p_id uuid, p_action text, p_method text, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare mid uuid := private.require_moderator(); a public.place_applications; pid uuid; tier public.place_tier;
begin
  if char_length(coalesce(p_reason,'')) < 3 then raise exception 'RAKSHA_REASON_REQUIRED'; end if;
  select * into a from public.place_applications where id = p_id for update;
  if a.id is null then raise exception 'RAKSHA_NOT_FOUND'; end if;
  if p_action in ('approve_verified','approve_partner','approve_community') then
    if p_action <> 'approve_community' and p_method not in ('visit','phone','document') then raise exception 'RAKSHA_METHOD_REQUIRED'; end if;
    if p_action = 'approve_partner' and not a.commitment_accepted then raise exception 'RAKSHA_NO_COMMITMENT'; end if;
    tier := case p_action when 'approve_verified' then 'verified' when 'approve_partner' then 'partner' else 'community_suggestion' end;
    insert into public.places(kind, name, point, address, phone, hours, offers, source, source_ref, tier, verified_until,
      partner_commitment_at, owner_user_id)
    values (a.place_kind, a.name, extensions.st_setsrid(extensions.st_makepoint(a.lng, a.lat), 4326)::extensions.geography,
      a.address, a.phone, a.hours, a.offers, case when a.kind = 'partner_application' then 'partner' else 'community' end, a.id::text, tier,
      case when tier in ('verified','partner') then now() + interval '6 months' end,
      case when tier = 'partner' then now() end,
      case when a.kind = 'partner_application' then a.applicant_user_id end)
    returning id into pid;
    if tier in ('verified','partner') then
      insert into public.place_verifications(place_id, moderator_id, method, notes) values (pid, mid, p_method, p_reason);
    end if;
    if a.kind = 'partner_application' then
      insert into public.user_roles(user_id, role, granted_by, reason) values (a.applicant_user_id, 'partner', mid, 'place approved')
        on conflict do nothing;
    end if;
    update public.place_applications set status = 'approved', place_id = pid, moderator_note = p_reason where id = a.id;
  elsif p_action in ('reject','needs_info') then
    update public.place_applications set status = case p_action when 'reject' then 'rejected'::public.moderation_status else 'needs_info'::public.moderation_status end,
      moderator_note = p_reason where id = a.id;
  else raise exception 'RAKSHA_BAD_ACTION';
  end if;
  insert into public.moderation_actions(moderator_id, target_type, target_id, action, reason) values (mid, 'application', a.id, p_action, p_reason);
  return jsonb_build_object('ok', true, 'place_id', pid);
end $$;

-- p_action: hide | unhide | reverify | downgrade | suspend
create or replace function public.moderate_place(p_id uuid, p_action text, p_method text, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare mid uuid := private.require_moderator();
begin
  if char_length(coalesce(p_reason,'')) < 3 then raise exception 'RAKSHA_REASON_REQUIRED'; end if;
  if p_action = 'hide' or p_action = 'suspend' then update public.places set hidden = true, hidden_reason = p_action || ': ' || p_reason where id = p_id;
  elsif p_action = 'unhide' then update public.places set hidden = false, hidden_reason = null where id = p_id;
  elsif p_action = 'reverify' then
    if p_method not in ('visit','phone','document') then raise exception 'RAKSHA_METHOD_REQUIRED'; end if;
    update public.places set verified_until = now() + interval '6 months',
      tier = case when tier in ('verified','partner') then tier else 'verified' end where id = p_id;
    insert into public.place_verifications(place_id, moderator_id, method, notes) values (p_id, mid, p_method, p_reason);
  elsif p_action = 'downgrade' then
    update public.places set tier = case when source = 'osm' then 'public_listing'::public.place_tier else 'community_suggestion'::public.place_tier end,
      verified_until = null where id = p_id;
  else raise exception 'RAKSHA_BAD_ACTION';
  end if;
  insert into public.moderation_actions(moderator_id, target_type, target_id, action, reason) values (mid, 'place', p_id, p_action, p_reason);
  return jsonb_build_object('ok', true);
end $$;

-- p_action: uphold (keeps place hidden) | dismiss (restores if it was auto-hidden)
create or replace function public.moderate_report(p_id uuid, p_action text, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare mid uuid := private.require_moderator(); r public.place_reports;
begin
  if char_length(coalesce(p_reason,'')) < 3 then raise exception 'RAKSHA_REASON_REQUIRED'; end if;
  select * into r from public.place_reports where id = p_id for update;
  if p_action = 'uphold' then
    update public.place_reports set status = 'approved' where id = r.id;
    update public.places set hidden = true, hidden_reason = 'report upheld: ' || p_reason where id = r.place_id;
  elsif p_action = 'dismiss' then
    update public.place_reports set status = 'rejected' where id = r.id;
    update public.places set hidden = false, hidden_reason = null where id = r.place_id and hidden_reason = 'serious_report_pending_review'
      and not exists (select 1 from public.place_reports x where x.place_id = r.place_id and x.serious and x.status = 'pending' and x.id <> r.id);
  else raise exception 'RAKSHA_BAD_ACTION';
  end if;
  insert into public.moderation_actions(moderator_id, target_type, target_id, action, reason) values (mid, 'place_report', r.id, p_action, p_reason);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.moderate_issue(p_id uuid, p_action text, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare mid uuid := private.require_moderator();
begin
  if char_length(coalesce(p_reason,'')) < 3 then raise exception 'RAKSHA_REASON_REQUIRED'; end if;
  if p_action not in ('approve','reject') then raise exception 'RAKSHA_BAD_ACTION'; end if;
  update public.issue_reports set status = case p_action when 'approve' then 'approved'::public.moderation_status else 'rejected'::public.moderation_status end
    where id = p_id;
  insert into public.moderation_actions(moderator_id, target_type, target_id, action, reason) values (mid, 'issue', p_id, p_action, p_reason);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.partner_places() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'kind', p.kind, 'tier', p.tier, 'hours', p.hours, 'phone', p.phone,
     'offers', p.offers, 'hidden', p.hidden, 'verified_until', p.verified_until,
     'open_reports', (select count(*) from public.place_reports r where r.place_id = p.id and r.status = 'pending'))), '[]'::jsonb)
  from public.places p where p.owner_user_id = auth.uid()
$$;

create or replace function public.partner_update_place(p_id uuid, p_hours text, p_phone text, p_offers text[])
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  update public.places set hours = nullif(p_hours,''), phone = nullif(p_phone,''), offers = coalesce(p_offers, '{}')
    where id = p_id and owner_user_id = private.require_uid();
  return jsonb_build_object('ok', found);
end $$;

-- Campus network ----------------------------------------------------------------------------------
create or replace function public.org_join(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid(); o public.organisations;
begin
  if not private.rate_ok('orgjoin:' || uid, 3600, 10) then return jsonb_build_object('ok', false, 'reason', 'rate_limited'); end if;
  select * into o from public.organisations where join_code_hash = private.hash_token(upper(trim(p_code)));
  if o.id is null then return jsonb_build_object('ok', false, 'reason', 'invalid_code'); end if;
  insert into public.organisation_members(org_id, user_id) values (o.id, uid) on conflict do nothing;
  return jsonb_build_object('ok', true, 'org_id', o.id, 'name', o.name);
end $$;

create or replace function public.org_set_opt_in(p_org uuid, p_opt_in boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid();
begin
  update public.organisation_members set opted_in_alerts = p_opt_in where org_id = p_org and user_id = uid;
  if p_opt_in then insert into public.consents(user_id, purpose, version) values (uid, 'campus_alerts', '2026-12-v1');
  else update public.consents set withdrawn_at = now() where user_id = uid and purpose = 'campus_alerts' and withdrawn_at is null; end if;
  return jsonb_build_object('ok', found);
end $$;

create or replace function public.my_orgs() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('org_id', o.id, 'name', o.name, 'kind', o.kind, 'opted_in', m.opted_in_alerts)), '[]'::jsonb)
  from public.organisation_members m join public.organisations o on o.id = m.org_id where m.user_id = auth.uid()
$$;

-- Campus officers see only ACTIVE, non-test alerts of opted-in members of their own organisation. No history, no card.
create or replace function public.campus_active_alerts() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid(); res jsonb;
begin
  if not public.has_role('campus_officer') then raise exception 'RAKSHA_FORBIDDEN' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('incident_id', i.id, 'org', o.name, 'name', p.display_name, 'phone', p.phone_e164,
      'status', i.status, 'started_at', i.started_at, 'last_fix_at', i.last_fix_at, 'accuracy_m', i.last_accuracy_m,
      'lat', extensions.st_y(i.last_point::extensions.geometry), 'lng', extensions.st_x(i.last_point::extensions.geometry))
      order by i.started_at), '[]'::jsonb)
    into res
    from public.incidents i
    join public.organisation_members m on m.user_id = i.user_id and m.opted_in_alerts
    join public.user_roles r on r.user_id = uid and r.role = 'campus_officer' and r.org_id = m.org_id
    join public.organisations o on o.id = m.org_id
    join public.profiles p on p.user_id = i.user_id
    where i.status in ('active','acknowledged') and not i.is_test;
  return res;
end $$;

create or replace function public.campus_acknowledge(p_incident uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid();
begin
  if not exists (select 1 from public.incidents i join public.organisation_members m on m.user_id = i.user_id and m.opted_in_alerts
      join public.user_roles r on r.user_id = uid and r.role = 'campus_officer' and r.org_id = m.org_id
      where i.id = p_incident and i.status in ('active','acknowledged')) then
    raise exception 'RAKSHA_FORBIDDEN' using errcode = '42501';
  end if;
  perform private.log_event(p_incident, 'campus', uid, 'campus_responding', '{}');
  return jsonb_build_object('ok', true);
end $$;

-- Admin --------------------------------------------------------------------------------------------
create or replace function private.require_admin() returns uuid language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_role('admin') then raise exception 'RAKSHA_FORBIDDEN' using errcode = '42501'; end if;
  return auth.uid();
end $$;

create or replace function public.admin_grant_role(p_email text, p_role public.app_role, p_org uuid, p_reason text, p_revoke boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare aid uuid := private.require_admin(); target uuid;
begin
  if char_length(coalesce(p_reason,'')) < 3 then raise exception 'RAKSHA_REASON_REQUIRED'; end if;
  select id into target from auth.users where lower(email) = lower(p_email);
  if target is null then return jsonb_build_object('ok', false, 'reason', 'no_such_user'); end if;
  if target = aid then raise exception 'RAKSHA_SELF_GRANT'; end if;
  if p_role = 'campus_officer' and p_org is null then raise exception 'RAKSHA_ORG_REQUIRED'; end if;
  if p_revoke then
    delete from public.user_roles where user_id = target and role = p_role and org_id is not distinct from p_org;
  else
    insert into public.user_roles(user_id, role, org_id, granted_by, reason) values (target, p_role, p_org, aid, p_reason) on conflict do nothing;
  end if;
  insert into public.audit_log(actor_id, action, target_type, target_id, reason)
    values (aid, case when p_revoke then 'role_revoke:' else 'role_grant:' end || p_role, 'user', target::text, p_reason);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.admin_org_create(p_name text, p_kind text, p_verified_method text, p_website text, p_phone text, p_services text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare aid uuid := private.require_admin(); code text; oid uuid;
begin
  code := upper(substr(translate(private.b64url(extensions.gen_random_bytes(8)), '-_', 'XY'), 1, 8));
  insert into public.organisations(name, kind, join_code_hash, verified_method, verified_at, website, phone, services)
    values (p_name, p_kind, private.hash_token(code), nullif(p_verified_method,''),
            case when nullif(p_verified_method,'') is not null then now() end, nullif(p_website,''), nullif(p_phone,''), nullif(p_services,''))
    returning id into oid;
  insert into public.audit_log(actor_id, action, target_type, target_id, reason) values (aid, 'org_create', 'organisation', oid::text, p_name);
  return jsonb_build_object('ok', true, 'org_id', oid, 'join_code', code);
end $$;

-- Aggregates only: no personal data.
create or replace function public.admin_stats() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'users', (select count(*) from public.profiles),
    'incidents_30d', (select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) from (select status::text k, count(*) v from public.incidents
        where started_at > now() - interval '30 days' and not is_test group by status) s),
    'drills_30d', (select count(*) from public.incidents where is_test and started_at > now() - interval '30 days'),
    'deliveries_7d', (select coalesce(jsonb_agg(jsonb_build_object('channel', channel, 'status', status, 'n', n)), '[]'::jsonb)
        from (select channel, status, count(*) n from public.notifications where created_at > now() - interval '7 days' group by 1, 2) d),
    'failed_24h', (select count(*) from public.notifications where status = 'failed' and failed_at > now() - interval '24 hours'),
    'stuck', (select count(*) from public.notifications where status in ('queued','retry','sending') and next_attempt_at < now() - interval '2 minutes'),
    'heartbeats', (select coalesce(jsonb_object_agg(job, jsonb_build_object('last_run_at', last_run_at, 'last_result', last_result)), '{}'::jsonb)
        from public.job_heartbeats),
    'pending_moderation', (select count(*) from public.place_applications where status = 'pending')
        + (select count(*) from public.place_reports where status = 'pending') + (select count(*) from public.issue_reports where status = 'pending'),
    'expiring_verifications_30d', (select count(*) from public.places where tier in ('verified','partner') and verified_until < now() + interval '30 days'),
    'channel_config', (select jsonb_object_agg(key, value) from public.app_config),
    'orgs', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'kind', kind)), '[]'::jsonb) from public.organisations),
    'server_now', now());
end $$;

-- Account: export and deletion ---------------------------------------------------------------------
create or replace function public.export_my_data() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := private.require_uid();
begin
  return jsonb_build_object(
    'exported_at', now(),
    'profile', (select to_jsonb(p) from public.profiles p where user_id = uid),
    'preferences', (select to_jsonb(p) from public.preferences p where user_id = uid),
    'roles', (select coalesce(jsonb_agg(role), '[]'::jsonb) from public.user_roles where user_id = uid),
    'consents', (select coalesce(jsonb_agg(to_jsonb(c)), '[]'::jsonb) from public.consents c where user_id = uid),
    'contacts', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'relationship', relationship, 'status', status, 'phone', phone_e164,
        'email', email, 'tier', tier, 'priority', priority)), '[]'::jsonb) from public.trusted_contacts where user_id = uid),
    'incidents', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'status', i.status, 'started_at', i.started_at, 'resolved_at', i.resolved_at,
        'is_test', i.is_test, 'notes', i.notes,
        'events', (select coalesce(jsonb_agg(jsonb_build_object('at', e.at, 'type', e.type) order by e.at), '[]'::jsonb) from public.incident_events e where e.incident_id = i.id))),
        '[]'::jsonb) from public.incidents i where i.user_id = uid and not (i.duress and i.status in ('active','acknowledged'))),
    'journeys', (select coalesce(jsonb_agg(jsonb_build_object('destination', destination_label, 'status', status, 'started_at', started_at, 'due_at', due_at)), '[]'::jsonb)
        from public.journeys where user_id = uid),
    'location_points', (select coalesce(jsonb_agg(jsonb_build_object('at', captured_at, 'lat', extensions.st_y(point::extensions.geometry),
        'lng', extensions.st_x(point::extensions.geometry), 'accuracy_m', accuracy_m)), '[]'::jsonb) from public.location_points where user_id = uid),
    'emergency_card', public.card_get());
end $$;

create or replace function public.delete_my_location_history() returns jsonb language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  delete from public.location_points lp where lp.user_id = private.require_uid()
    and not exists (select 1 from public.incidents i where i.share_session_id = lp.session_id and i.status in ('active','acknowledged'));
  get diagnostics n = row_count;
  return jsonb_build_object('deleted', n);
end $$;

create or replace function public.delete_my_account(p_confirm text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid();
begin
  if p_confirm <> 'DELETE' then raise exception 'RAKSHA_CONFIRM_REQUIRED'; end if;
  if exists (select 1 from public.incidents where user_id = uid and status in ('active','acknowledged')) then
    return jsonb_build_object('ok', false, 'reason', 'sos_active');
  end if;
  update public.consents set user_id = null where user_id = uid; -- pseudonymised proof of consent
  update public.audit_log set actor_id = null where actor_id = uid;
  delete from auth.users where id = uid; -- cascades to every table holding her data
  return jsonb_build_object('ok', true);
end $$;

-- Function privileges ---------------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
-- Token-gated functions are callable without login.
grant execute on function public.invite_get(text), public.invite_respond(text, boolean, public.lang),
  public.invite_register_push(text, text, text, text), public.track_get(text), public.track_opened(text), public.track_ack(text),
  public.push_receipt(uuid, text), public.places_nearby(double precision, double precision, int, public.place_kind[], int),
  public.issues_nearby(double precision, double precision, int), public.has_role(public.app_role) to anon;
-- Service-only functions (Edge Functions and pg_cron).
revoke execute on function public.dispatch_tick(), public.dispatch_claim(int),
  public.dispatch_report(uuid, int, text, text, text, text, boolean, uuid), public.retention_run(),
  public.telegram_link(text, bigint), public.telegram_ack(uuid, bigint) from authenticated, anon, public;
grant execute on function public.dispatch_tick(), public.dispatch_claim(int),
  public.dispatch_report(uuid, int, text, text, text, text, boolean, uuid), public.retention_run(),
  public.telegram_link(text, bigint), public.telegram_ack(uuid, bigint) to service_role;
