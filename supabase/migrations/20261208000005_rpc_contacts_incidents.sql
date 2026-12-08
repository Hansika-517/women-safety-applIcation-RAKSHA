-- RAKSHA server functions: tokens, PIN, contacts, incidents, sharing, tracking, journeys, messages.
-- All state transitions use the server clock (now()).

-- Token helpers -----------------------------------------------------------------
create or replace function private.b64url(b bytea) returns text language sql immutable as
$$ select rtrim(translate(encode(b, 'base64'), E'+/\n', '-_'), '=') $$;

create or replace function private.hash_token(t text) returns text language sql immutable as
$$ select encode(extensions.digest(t, 'sha256'), 'hex') $$;

-- Deterministic link token for a share_tokens row: never stored, recomputed when composing.
create or replace function private.link_token(token_id uuid) returns text
language sql stable security definer set search_path = '' as
$$ select private.b64url(extensions.hmac(token_id::text, private.secret('token_hmac'), 'sha256')) $$;

create or replace function private.receipt_sig(nid uuid) returns text
language sql stable security definer set search_path = '' as
$$ select private.b64url(extensions.hmac(nid::text, private.secret('receipt_hmac'), 'sha256')) $$;

create or replace function private.cfg(k text) returns text language sql stable security definer set search_path = '' as
$$ select value from public.app_config where key = k $$;

create or replace function private.require_uid() returns uuid language plpgsql stable as $$
begin
  if auth.uid() is null then raise exception 'RAKSHA_AUTH_REQUIRED' using errcode = '28000'; end if;
  return auth.uid();
end $$;

create or replace function private.log_event(p_incident uuid, p_actor_type text, p_actor uuid, p_type text, p_data jsonb default '{}')
returns void language sql security definer set search_path = '' as
$$ insert into public.incident_events(incident_id, actor_type, actor_id, type, data) values (p_incident, p_actor_type, p_actor, p_type, p_data) $$;

-- PIN ------------------------------------------------------------------------------
create or replace function public.pin_set(p_new_pin text, p_duress_pin text default null, p_current_pin text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid(); r record; pep text := private.secret('pin_pepper');
begin
  if p_new_pin !~ '^[0-9]{4,8}$' then raise exception 'RAKSHA_PIN_FORMAT'; end if;
  if p_duress_pin is not null and (p_duress_pin !~ '^[0-9]{4,8}$' or p_duress_pin = p_new_pin) then
    raise exception 'RAKSHA_DURESS_FORMAT';
  end if;
  select * into r from private.pins where user_id = uid;
  if found then
    if p_current_pin is null or extensions.crypt(p_current_pin || pep, r.pin_hash) <> r.pin_hash then
      return jsonb_build_object('ok', false, 'error', 'current_pin_wrong');
    end if;
  end if;
  insert into private.pins(user_id, pin_hash, duress_hash, failed_attempts, locked_until, updated_at)
  values (uid, extensions.crypt(p_new_pin || pep, extensions.gen_salt('bf', 10)),
          case when p_duress_pin is null then null else extensions.crypt(p_duress_pin || pep, extensions.gen_salt('bf', 10)) end,
          0, null, now())
  on conflict (user_id) do update set pin_hash = excluded.pin_hash, duress_hash = excluded.duress_hash,
     failed_attempts = 0, locked_until = null, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.pin_status() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('has_pin', exists(select 1 from private.pins where user_id = auth.uid()),
                            'has_duress', exists(select 1 from private.pins where user_id = auth.uid() and duress_hash is not null))
$$;

-- Returns 'ok' | 'duress' | 'wrong' | 'locked' | 'none'
create or replace function private.pin_check(p_uid uuid, p_pin text) returns text
language plpgsql security definer set search_path = '' as $$
declare r record; pep text := private.secret('pin_pepper');
begin
  select * into r from private.pins where user_id = p_uid for update;
  if not found then return 'none'; end if;
  if r.locked_until is not null and r.locked_until > now() then return 'locked'; end if;
  if p_pin is not null and extensions.crypt(p_pin || pep, r.pin_hash) = r.pin_hash then
    update private.pins set failed_attempts = 0, locked_until = null where user_id = p_uid;
    return 'ok';
  end if;
  if p_pin is not null and r.duress_hash is not null and extensions.crypt(p_pin || pep, r.duress_hash) = r.duress_hash then
    update private.pins set failed_attempts = 0, locked_until = null where user_id = p_uid;
    return 'duress';
  end if;
  update private.pins set failed_attempts = failed_attempts + 1,
    locked_until = case when failed_attempts + 1 >= 5
      then now() + least(interval '15 minutes', interval '30 seconds' * power(2, failed_attempts + 1 - 5)) end
    where user_id = p_uid;
  return 'wrong';
end $$;

-- Contacts and invitations ------------------------------------------------------------
create or replace function private.new_invite(p_contact uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare t text := private.b64url(extensions.gen_random_bytes(32));
begin
  update public.contact_invites set expires_at = now() where contact_id = p_contact and accepted_at is null and expires_at > now();
  insert into public.contact_invites(contact_id, token_hash) values (p_contact, private.hash_token(t));
  return t;
end $$;

create or replace function public.contact_create(p_name text, p_relationship text, p_language public.lang,
  p_priority int, p_tier public.contact_tier, p_phone text, p_email text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid(); cid uuid;
begin
  if not private.rate_ok('contact_create:' || uid, 3600, 20) then raise exception 'RAKSHA_RATE_LIMIT'; end if;
  insert into public.trusted_contacts(user_id, name, relationship, language, priority, tier, phone_e164, email)
    values (uid, p_name, nullif(p_relationship,''), coalesce(p_language,'en'), coalesce(p_priority,1), coalesce(p_tier,'immediate'),
            nullif(p_phone,''), nullif(p_email,''))
    returning id into cid;
  return jsonb_build_object('contact_id', cid, 'invite_token', private.new_invite(cid));
end $$;

create or replace function public.contact_reinvite(p_contact uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid();
begin
  if not exists (select 1 from public.trusted_contacts where id = p_contact and user_id = uid) then raise exception 'RAKSHA_NOT_FOUND'; end if;
  if not private.rate_ok('reinvite:' || uid, 3600, 20) then raise exception 'RAKSHA_RATE_LIMIT'; end if;
  return jsonb_build_object('invite_token', private.new_invite(p_contact));
end $$;

create or replace function private.invite_row(p_token text) returns public.contact_invites
language sql stable security definer set search_path = '' as $$
  select * from public.contact_invites where token_hash = private.hash_token(p_token) and expires_at > now() and declined_at is null
$$;

create or replace function public.invite_get(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare i public.contact_invites; c public.trusted_contacts; owner text;
begin
  i := private.invite_row(p_token);
  if i.id is null then return jsonb_build_object('valid', false); end if;
  select * into c from public.trusted_contacts where id = i.contact_id;
  if c.status = 'removed' then return jsonb_build_object('valid', false); end if;
  select display_name into owner from public.profiles where user_id = c.user_id;
  return jsonb_build_object('valid', true, 'owner_name', owner, 'contact_name', c.name, 'language', c.language,
    'status', c.status, 'accepted', i.accepted_at is not null, 'expires_at', i.expires_at,
    'has_push', exists(select 1 from public.push_subscriptions where contact_id = c.id),
    'has_telegram', c.telegram_chat_id is not null,
    'telegram_bot', private.cfg('telegram_bot_username'));
end $$;

create or replace function public.invite_respond(p_token text, p_accept boolean, p_language public.lang default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare i public.contact_invites;
begin
  i := private.invite_row(p_token);
  if i.id is null then return jsonb_build_object('ok', false); end if;
  if p_accept then
    update public.contact_invites set accepted_at = coalesce(accepted_at, now()) where id = i.id;
    update public.trusted_contacts set status = 'verified', verified_at = coalesce(verified_at, now()),
      language = coalesce(p_language, language) where id = i.contact_id and status <> 'removed';
  else
    update public.contact_invites set declined_at = now() where id = i.id;
    update public.trusted_contacts set status = 'declined' where id = i.contact_id and status <> 'removed';
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.invite_register_push(p_token text, p_endpoint text, p_p256dh text, p_auth text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare i public.contact_invites;
begin
  i := private.invite_row(p_token);
  if i.id is null or i.accepted_at is null then return jsonb_build_object('ok', false); end if;
  if p_endpoint !~ '^https://' then raise exception 'RAKSHA_BAD_ENDPOINT'; end if;
  insert into public.push_subscriptions(contact_id, endpoint, p256dh, auth)
    values (i.contact_id, p_endpoint, p_p256dh, p_auth)
    on conflict (endpoint) do update set contact_id = excluded.contact_id, user_id = null,
      p256dh = excluded.p256dh, auth = excluded.auth, failed_count = 0;
  insert into public.contact_channels(contact_id, channel, health) values (i.contact_id, 'push', 'unknown')
    on conflict do nothing;
  return jsonb_build_object('ok', true);
end $$;

-- Called by the Telegram webhook Edge Function (service role only).
create or replace function public.telegram_link(p_token text, p_chat_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i public.contact_invites; c public.trusted_contacts; owner text;
begin
  i := private.invite_row(p_token);
  if i.id is null then return jsonb_build_object('ok', false, 'reason', 'invalid'); end if;
  if i.accepted_at is null then return jsonb_build_object('ok', false, 'reason', 'not_accepted'); end if;
  update public.trusted_contacts set telegram_chat_id = p_chat_id where id = i.contact_id returning * into c;
  insert into public.contact_channels(contact_id, channel, health, last_ok_at) values (c.id, 'telegram', 'ok', now())
    on conflict (contact_id, channel) do update set health = 'ok', last_ok_at = now();
  select display_name into owner from public.profiles where user_id = c.user_id;
  return jsonb_build_object('ok', true, 'owner_name', owner, 'language', c.language);
end $$;

-- Queueing ------------------------------------------------------------------------------
-- Live channels a contact can currently receive on.
create or replace function private.contact_channels_for(c public.trusted_contacts) returns public.channel[]
language plpgsql stable security definer set search_path = '' as $$
declare ch public.channel[] := '{}';
begin
  if exists (select 1 from public.push_subscriptions where contact_id = c.id) then ch := ch || 'push'::public.channel; end if;
  if c.telegram_chat_id is not null then ch := ch || 'telegram'::public.channel; end if;
  if c.email is not null and private.cfg('email_enabled') = 'true' then ch := ch || 'email'::public.channel; end if;
  if c.phone_e164 is not null and private.cfg('sms_gateway_enabled') = 'true' then ch := ch || 'sms_gateway'::public.channel; end if;
  if private.cfg('demo_mode') = 'true' then ch := ch || 'mock'::public.channel; end if;
  return ch;
end $$;

create or replace function private.ensure_token(p_session uuid, p_contact uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare tid uuid;
begin
  select id into tid from public.share_tokens where session_id = p_session and contact_id = p_contact;
  if tid is null then
    tid := gen_random_uuid();
    insert into public.share_tokens(id, session_id, contact_id, token_hash, expires_at)
      values (tid, p_session, p_contact, private.hash_token(private.link_token(tid)),
              (select expires_at from public.share_sessions where id = p_session));
    insert into public.share_recipients(session_id, contact_id) values (p_session, p_contact) on conflict do nothing;
  end if;
  return tid;
end $$;

-- Queue one notification per live channel for a contact. Returns number queued.
create or replace function private.queue_for_contact(p_user uuid, p_kind public.notification_kind, c public.trusted_contacts,
  p_incident uuid, p_journey uuid, p_session uuid, p_message uuid, p_round int, p_is_test boolean) returns int
language plpgsql security definer set search_path = '' as $$
declare ch public.channel; n int := 0; tid uuid;
begin
  if p_session is not null then tid := private.ensure_token(p_session, c.id); end if;
  foreach ch in array private.contact_channels_for(c) loop
    insert into public.notifications(user_id, kind, channel, contact_id, incident_id, journey_id, share_session_id, message_id,
      share_token_id, round, is_test)
    values (p_user, p_kind, ch, c.id, p_incident, p_journey, p_session, p_message, tid, p_round, p_is_test)
    on conflict do nothing;
    n := n + 1;
  end loop;
  if n = 0 and p_incident is not null then
    perform private.log_event(p_incident, 'system', null, 'no_live_channel', jsonb_build_object('contact_id', c.id));
  end if;
  return n;
end $$;

-- Alert contacts about an incident. p_scope: 'immediate' | 'all_unacked' | 'notified'
create or replace function private.queue_incident(p_incident uuid, p_kind public.notification_kind, p_round int, p_scope text)
returns int language plpgsql security definer set search_path = '' as $$
declare inc public.incidents; c public.trusted_contacts; n int := 0;
begin
  select * into inc from public.incidents where id = p_incident;
  for c in select * from public.trusted_contacts t where t.user_id = inc.user_id and t.status = 'verified'
      and (p_scope <> 'immediate' or t.tier = 'immediate')
      and (p_scope <> 'all_unacked' or not exists (select 1 from public.acknowledgements a where a.incident_id = inc.id and a.contact_id = t.id))
      and (p_scope <> 'notified' or exists (select 1 from public.share_tokens s where s.session_id = inc.share_session_id and s.contact_id = t.id))
      and (inc.journey_id is null or p_scope = 'notified' or p_scope = 'all_unacked'
           or exists (select 1 from public.journey_contacts jc where jc.journey_id = inc.journey_id and jc.contact_id = t.id))
    order by t.priority loop
    n := n + private.queue_for_contact(inc.user_id, p_kind, c, inc.id, inc.journey_id, inc.share_session_id, null, p_round, inc.is_test);
  end loop;
  return n;
end $$;

-- Location --------------------------------------------------------------------------------
create or replace function private.add_point(p_user uuid, p_session uuid, p_lat double precision, p_lng double precision,
  p_acc real, p_captured timestamptz, p_battery int) returns void
language plpgsql security definer set search_path = '' as $$
declare pt extensions.geography; cap timestamptz := least(coalesce(p_captured, now()), now());
begin
  if p_lat is null or p_lng is null then return; end if;
  if p_lat not between -90 and 90 or p_lng not between -180 and 180 then raise exception 'RAKSHA_BAD_COORDS'; end if;
  pt := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography;
  insert into public.location_points(session_id, user_id, captured_at, point, accuracy_m, battery_pct)
    values (p_session, p_user, cap, pt, p_acc, p_battery);
  update public.share_sessions set last_battery_pct = coalesce(p_battery, last_battery_pct) where id = p_session;
  update public.incidents set last_point = pt, last_accuracy_m = p_acc, last_fix_at = cap
    where share_session_id = p_session and status in ('active','acknowledged') and (last_fix_at is null or last_fix_at <= cap);
end $$;

create or replace function public.location_post(p_session uuid, p_lat double precision, p_lng double precision,
  p_accuracy real, p_captured_at timestamptz, p_battery int default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid(); s public.share_sessions; c public.trusted_contacts;
begin
  select * into s from public.share_sessions where id = p_session and user_id = uid;
  if s.id is null then raise exception 'RAKSHA_NOT_FOUND'; end if;
  if s.stopped_at is not null or (s.expires_at is not null and s.expires_at <= now()) then
    return jsonb_build_object('ok', false, 'stopped', true);
  end if;
  if not private.rate_ok('loc:' || p_session, 2, 2) then return jsonb_build_object('ok', true, 'throttled', true); end if;
  perform private.add_point(uid, p_session, p_lat, p_lng, p_accuracy, p_captured_at, p_battery);
  -- M6d: one low-battery alert per session, only to that session's recipients.
  if p_battery is not null and s.battery_alert_threshold is not null and s.battery_alert_sent_at is null
     and p_battery <= s.battery_alert_threshold then
    update public.share_sessions set battery_alert_sent_at = now() where id = s.id and battery_alert_sent_at is null;
    if found then
      for c in select t.* from public.trusted_contacts t join public.share_recipients r on r.contact_id = t.id
               where r.session_id = s.id and t.status = 'verified' loop
        perform private.queue_for_contact(uid, 'battery_low', c, null, null, s.id, null, 0, false);
      end loop;
    end if;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Incidents (F1, F5) --------------------------------------------------------------------------
create or replace function private.ack_timeout(p_user uuid, p_is_test boolean) returns int
language sql stable security definer set search_path = '' as $$
  select case when p_is_test or private.cfg('demo_mode') = 'true'
              then coalesce(private.cfg('demo_ack_timeout_s')::int, 30)
              else (select ack_timeout_s from public.preferences where user_id = p_user) end
$$;

create or replace function private.open_incident(p_user uuid, p_client_key uuid, p_source public.incident_source, p_is_test boolean,
  p_device_created_at timestamptz, p_journey uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare sid uuid; iid uuid;
begin
  insert into public.share_sessions(user_id, purpose) values (p_user, 'sos') returning id into sid;
  insert into public.incidents(user_id, client_key, source, is_test, share_session_id, journey_id, device_created_at, next_escalation_at)
    values (p_user, p_client_key, p_source, p_is_test, sid, p_journey, p_device_created_at,
            now() + make_interval(secs => coalesce(private.ack_timeout(p_user, p_is_test), 180)))
    returning id into iid;
  perform private.log_event(iid, case when p_source = 'journey' then 'system' else 'user' end, p_user, 'created',
     jsonb_build_object('source', p_source, 'is_test', p_is_test, 'device_created_at', p_device_created_at));
  return iid;
end $$;

create or replace function public.incident_create(p_client_key uuid, p_lat double precision default null, p_lng double precision default null,
  p_accuracy real default null, p_fix_at timestamptz default null, p_device_created_at timestamptz default null,
  p_source public.incident_source default 'button', p_is_test boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid(); inc public.incidents; iid uuid; n int;
begin
  select * into inc from public.incidents where user_id = uid and client_key = p_client_key;
  if found then return jsonb_build_object('incident_id', inc.id, 'created', false, 'share_session_id', inc.share_session_id); end if;
  select * into inc from public.incidents where user_id = uid and status in ('active','acknowledged');
  if found then return jsonb_build_object('incident_id', inc.id, 'created', false, 'share_session_id', inc.share_session_id); end if;
  if p_source = 'journey' then raise exception 'RAKSHA_BAD_SOURCE'; end if;
  -- A genuine SOS is never rejected; heavy use is only flagged.
  if not private.rate_ok('sos:' || uid, 3600, 20) then
    insert into public.audit_log(actor_id, action, target_type) values (uid, 'sos_rate_flag', 'incident');
  end if;
  begin
    iid := private.open_incident(uid, p_client_key, p_source, p_is_test, p_device_created_at, null);
  exception when unique_violation then
    select * into inc from public.incidents where user_id = uid and (client_key = p_client_key or status in ('active','acknowledged')) limit 1;
    return jsonb_build_object('incident_id', inc.id, 'created', false, 'share_session_id', inc.share_session_id);
  end;
  select * into inc from public.incidents where id = iid;
  perform private.add_point(uid, inc.share_session_id, p_lat, p_lng, p_accuracy, p_fix_at, null);
  n := private.queue_incident(iid, 'sos', 0, 'immediate');
  perform private.log_event(iid, 'system', null, 'queued', jsonb_build_object('notifications', n));
  return jsonb_build_object('incident_id', iid, 'created', true, 'share_session_id', inc.share_session_id, 'queued', n);
end $$;

-- End an incident. p_reason: 'safe' | 'false_alarm'. Duress PIN looks identical to success.
create or replace function public.incident_end(p_incident uuid, p_pin text, p_reason text default 'safe')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid(); inc public.incidents; chk text; lk timestamptz;
begin
  select * into inc from public.incidents where id = p_incident and user_id = uid for update;
  if inc.id is null then raise exception 'RAKSHA_NOT_FOUND'; end if;
  if inc.display_status in ('resolved','cancelled') then return jsonb_build_object('result', 'resolved'); end if;
  chk := private.pin_check(uid, p_pin);
  if chk = 'locked' or chk = 'wrong' then
    select locked_until into lk from private.pins where user_id = uid;
    perform private.log_event(inc.id, 'user', uid, 'pin_failed', '{}');
    return jsonb_build_object('result', case when lk > now() then 'locked' else 'wrong_pin' end, 'locked_until', lk);
  end if;
  if chk = 'duress' then
    update public.incidents set display_status = 'resolved', duress = true where id = inc.id;
    perform private.log_event(inc.id, 'user', uid, 'duress_pin', '{}');
    perform private.queue_incident(inc.id, 'sos_escalation', 900, 'all_unacked');
    return jsonb_build_object('result', 'resolved');
  end if;
  -- 'ok' or 'none' (no PIN configured: the client asked for explicit confirmation)
  if p_reason = 'false_alarm' and now() - inc.started_at <= interval '30 seconds' then
    update public.incidents set status = 'cancelled', display_status = 'cancelled', resolved_at = now() where id = inc.id;
    perform private.log_event(inc.id, 'user', uid, 'cancelled', jsonb_build_object('pin', chk));
    perform private.queue_incident(inc.id, 'sos_cancelled', 0, 'notified');
  else
    update public.incidents set status = 'resolved', display_status = 'resolved', resolved_at = now() where id = inc.id;
    perform private.log_event(inc.id, 'user', uid, 'resolved', jsonb_build_object('pin', chk));
    perform private.queue_incident(inc.id, 'sos_resolved', 0, 'notified');
  end if;
  update public.share_sessions set stopped_at = now() where id = inc.share_session_id and stopped_at is null;
  -- 15-minute closing view so contacts can see that she marked herself safe.
  update public.share_tokens set expires_at = now() + interval '15 minutes' where session_id = inc.share_session_id;
  update public.notifications set status = 'skipped' where incident_id = inc.id and status in ('queued','retry')
    and kind in ('sos','sos_escalation');
  if inc.journey_id is not null then
    update public.journeys set status = 'completed', completed_at = now() where id = inc.journey_id and status = 'alerted';
  end if;
  return jsonb_build_object('result', 'resolved');
end $$;

-- Owner's view of an incident. After a duress PIN it shows only the neutral "resolved" state.
create or replace function public.incident_view(p_incident uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := private.require_uid(); inc public.incidents; masked boolean;
begin
  select * into inc from public.incidents where id = p_incident and user_id = uid;
  if inc.id is null then return null; end if;
  masked := inc.duress and inc.status in ('active','acknowledged');
  if masked then
    return jsonb_build_object('id', inc.id, 'status', 'resolved', 'masked', true);
  end if;
  return jsonb_build_object(
    'id', inc.id, 'status', inc.status, 'is_test', inc.is_test, 'source', inc.source, 'duress', inc.duress,
    'started_at', inc.started_at, 'acknowledged_at', inc.acknowledged_at, 'resolved_at', inc.resolved_at,
    'device_created_at', inc.device_created_at, 'escalation_level', inc.escalation_level,
    'next_escalation_at', inc.next_escalation_at, 'share_session_id', inc.share_session_id, 'server_now', now(),
    'last_fix', case when inc.last_point is null then null else jsonb_build_object(
        'lat', extensions.st_y(inc.last_point::extensions.geometry), 'lng', extensions.st_x(inc.last_point::extensions.geometry),
        'accuracy_m', inc.last_accuracy_m, 'at', inc.last_fix_at) end,
    'contacts', coalesce((select jsonb_agg(jsonb_build_object(
        'contact_id', t.id, 'name', t.name, 'priority', t.priority, 'tier', t.tier,
        'opened_at', st.first_opened_at,
        'acknowledged_at', (select a.at from public.acknowledgements a where a.incident_id = inc.id and a.contact_id = t.id),
        'deliveries', coalesce((select jsonb_agg(jsonb_build_object('channel', n.channel, 'kind', n.kind, 'round', n.round,
             'status', n.status, 'attempts', n.attempts, 'accepted_at', n.accepted_at, 'delivered_at', n.delivered_at,
             'failed_at', n.failed_at, 'last_error', n.last_error) order by n.created_at)
           from public.notifications n where n.incident_id = inc.id and n.contact_id = t.id), '[]'::jsonb),
        'no_live_channel', exists (select 1 from public.incident_events e where e.incident_id = inc.id and e.type = 'no_live_channel'
                                   and (e.data->>'contact_id')::uuid = t.id))
        order by t.priority)
      from public.trusted_contacts t
      left join public.share_tokens st on st.session_id = inc.share_session_id and st.contact_id = t.id
      where t.user_id = uid and (st.id is not null or exists (select 1 from public.notifications n2 where n2.incident_id = inc.id and n2.contact_id = t.id)
            or exists (select 1 from public.incident_events e2 where e2.incident_id = inc.id and e2.type = 'no_live_channel' and (e2.data->>'contact_id')::uuid = t.id))
    ), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(jsonb_build_object('at', e.at, 'type', e.type, 'actor_type', e.actor_type) order by e.at)
       from public.incident_events e where e.incident_id = inc.id), '[]'::jsonb)
  );
end $$;

create or replace function public.incident_current() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', id) from public.incidents
  where user_id = auth.uid() and display_status in ('active','acknowledged') limit 1
$$;

create or replace function public.incident_history() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'status', status, 'is_test', is_test, 'source', source,
      'started_at', started_at, 'resolved_at', resolved_at, 'notes', notes, 'duress', duress) order by started_at desc), '[]'::jsonb)
  from public.incidents where user_id = auth.uid() and not (duress and status in ('active','acknowledged'))
$$;

create or replace function public.incident_set_notes(p_incident uuid, p_notes text) returns void
language sql security definer set search_path = '' as $$
  update public.incidents set notes = p_notes where id = p_incident and user_id = auth.uid()
$$;

-- Tracking page (no login, token only) ------------------------------------------------------------
create or replace function private.token_row(p_token text) returns public.share_tokens
language sql stable security definer set search_path = '' as $$
  select * from public.share_tokens where token_hash = private.hash_token(p_token)
    and revoked_at is null and (expires_at is null or expires_at > now())
$$;

create or replace function private.decrypt(b bytea) returns text language sql stable security definer set search_path = '' as
$$ select case when b is null then null else extensions.pgp_sym_decrypt(b, private.secret('card_key')) end $$;

create or replace function public.track_get(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare st public.share_tokens; s public.share_sessions; inc public.incidents; j public.journeys; c public.trusted_contacts;
        p public.profiles; card jsonb := null; lastp record; live boolean;
begin
  if p_token is null or length(p_token) < 20 then return jsonb_build_object('valid', false); end if;
  if not private.rate_ok('track:' || left(private.hash_token(p_token), 16), 60, 120) then return jsonb_build_object('valid', false, 'rate_limited', true); end if;
  st := private.token_row(p_token);
  if st.id is null then return jsonb_build_object('valid', false); end if;
  select * into s from public.share_sessions where id = st.session_id;
  select * into c from public.trusted_contacts where id = st.contact_id;
  if c.status = 'removed' then return jsonb_build_object('valid', false); end if;
  select * into p from public.profiles where user_id = s.user_id;
  select * into inc from public.incidents where share_session_id = s.id;
  select * into j from public.journeys where share_session_id = s.id or id = inc.journey_id limit 1;
  live := s.stopped_at is null and (s.expires_at is null or s.expires_at > now());
  select lp.captured_at, lp.received_at, lp.accuracy_m, lp.battery_pct,
         extensions.st_y(lp.point::extensions.geometry) as lat, extensions.st_x(lp.point::extensions.geometry) as lng
    into lastp from public.location_points lp where lp.session_id = s.id order by lp.captured_at desc limit 1;
  if inc.id is not null and inc.status in ('active','acknowledged')
     and (select share_card_during_sos from public.preferences where user_id = s.user_id) then
    select jsonb_build_object('blood_group', ec.blood_group, 'allergies', private.decrypt(ec.allergies_enc),
      'conditions', private.decrypt(ec.conditions_enc), 'medicines', private.decrypt(ec.medicines_enc), 'notes', private.decrypt(ec.notes_enc))
      into card from public.emergency_cards ec where ec.user_id = s.user_id;
    if card is not null then
      insert into public.audit_log(actor_id, action, target_type, target_id) values (null, 'card_read_by_contact', 'incident', inc.id::text);
    end if;
  end if;
  return jsonb_build_object('valid', true, 'purpose', s.purpose, 'owner_name', p.display_name, 'owner_phone', p.phone_e164,
    'contact_name', c.name, 'contact_language', c.language, 'live', live, 'server_now', now(),
    'session_started_at', s.started_at, 'session_expires_at', s.expires_at, 'stopped_at', s.stopped_at,
    'token_expires_at', st.expires_at, 'battery_pct', s.last_battery_pct,
    'incident', case when inc.id is null then null else jsonb_build_object('status', inc.status, 'is_test', inc.is_test,
        'duress', inc.duress, 'source', inc.source, 'started_at', inc.started_at, 'device_created_at', inc.device_created_at,
        'resolved_at', inc.resolved_at, 'escalation_level', inc.escalation_level,
        'you_acknowledged', exists (select 1 from public.acknowledgements a where a.incident_id = inc.id and a.contact_id = c.id),
        'acknowledged_by', coalesce((select jsonb_agg(jsonb_build_object('name', t.name, 'at', a.at) order by a.at)
            from public.acknowledgements a join public.trusted_contacts t on t.id = a.contact_id where a.incident_id = inc.id), '[]'::jsonb)) end,
    'journey', case when j.id is null then null else jsonb_build_object('destination', j.destination_label, 'due_at', j.due_at,
        'status', j.status) end,
    'last', case when lastp is null or not (live or inc.status in ('resolved','cancelled')) then null else jsonb_build_object(
        'lat', lastp.lat, 'lng', lastp.lng, 'accuracy_m', lastp.accuracy_m, 'captured_at', lastp.captured_at,
        'received_at', lastp.received_at) end,
    'trail', case when not live then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('lat', extensions.st_y(x.point::extensions.geometry),
        'lng', extensions.st_x(x.point::extensions.geometry), 'at', x.captured_at) order by x.captured_at)
        from (select * from public.location_points where session_id = s.id order by captured_at desc limit 30) x), '[]'::jsonb) end,
    'card', card);
end $$;

create or replace function public.track_opened(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
declare st public.share_tokens; inc uuid;
begin
  st := private.token_row(p_token);
  if st.id is null then return; end if;
  update public.share_tokens set first_opened_at = coalesce(first_opened_at, now()) where id = st.id and first_opened_at is null;
  if found then
    select id into inc from public.incidents where share_session_id = st.session_id;
    if inc is not null then perform private.log_event(inc, 'contact', st.contact_id, 'link_opened', '{}'); end if;
  end if;
end $$;

create or replace function private.acknowledge(st public.share_tokens, p_via text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare inc public.incidents;
begin
  select * into inc from public.incidents where share_session_id = st.session_id for update;
  if inc.id is null then return jsonb_build_object('ok', false, 'reason', 'not_an_alert'); end if;
  if inc.status not in ('active','acknowledged') then return jsonb_build_object('ok', false, 'reason', 'closed'); end if;
  insert into public.acknowledgements(incident_id, contact_id, via) values (inc.id, st.contact_id, p_via) on conflict do nothing;
  if found then
    perform private.log_event(inc.id, 'contact', st.contact_id, 'acknowledged', jsonb_build_object('via', p_via));
  end if;
  if inc.status = 'active' then
    update public.incidents set status = 'acknowledged', acknowledged_at = now(),
      display_status = case when duress then display_status else 'acknowledged' end where id = inc.id;
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.track_ack(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare st public.share_tokens;
begin
  st := private.token_row(p_token);
  if st.id is null then return jsonb_build_object('ok', false, 'reason', 'invalid'); end if;
  return private.acknowledge(st, 'web');
end $$;

-- Telegram inline "I'm responding" button carries the share token id; service role only.
create or replace function public.telegram_ack(p_share_token_id uuid, p_chat_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare st public.share_tokens;
begin
  select s.* into st from public.share_tokens s join public.trusted_contacts c on c.id = s.contact_id
    where s.id = p_share_token_id and c.telegram_chat_id = p_chat_id and s.revoked_at is null and (s.expires_at is null or s.expires_at > now());
  if st.id is null then return jsonb_build_object('ok', false, 'reason', 'invalid'); end if;
  return private.acknowledge(st, 'telegram');
end $$;

-- Web Push delivery receipt, posted by the contact's service worker.
create or replace function public.push_receipt(p_notification uuid, p_sig text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_sig is distinct from private.receipt_sig(p_notification) then return jsonb_build_object('ok', false); end if;
  update public.notifications set status = 'delivered', delivered_at = coalesce(delivered_at, now())
    where id = p_notification and channel = 'push' and status in ('accepted','sending','retry');
  return jsonb_build_object('ok', true);
end $$;

-- Location sharing outside emergencies (M5) ------------------------------------------------------------
create or replace function public.share_start(p_contact_ids uuid[], p_minutes int, p_battery_threshold int default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid(); sid uuid; c public.trusted_contacts; n int := 0;
begin
  if p_minutes not between 5 and 720 then raise exception 'RAKSHA_BAD_DURATION'; end if;
  if coalesce(array_length(p_contact_ids, 1), 0) = 0 then raise exception 'RAKSHA_NO_RECIPIENTS'; end if;
  insert into public.share_sessions(user_id, purpose, expires_at, battery_alert_threshold)
    values (uid, 'manual', now() + make_interval(mins => p_minutes), p_battery_threshold) returning id into sid;
  for c in select * from public.trusted_contacts where user_id = uid and status = 'verified' and id = any(p_contact_ids) loop
    n := n + private.queue_for_contact(uid, 'share_started', c, null, null, sid, null, 0, false);
  end loop;
  return jsonb_build_object('session_id', sid, 'queued', n,
    'recipients', (select count(*) from public.share_recipients where session_id = sid));
end $$;

create or replace function public.share_stop(p_session uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid(); s public.share_sessions; c public.trusted_contacts;
begin
  select * into s from public.share_sessions where id = p_session and user_id = uid for update;
  if s.id is null then raise exception 'RAKSHA_NOT_FOUND'; end if;
  if exists (select 1 from public.incidents where share_session_id = s.id and status in ('active','acknowledged')) then
    return jsonb_build_object('ok', false, 'reason', 'sos_active');
  end if;
  if exists (select 1 from public.journeys where share_session_id = s.id and status in ('active','overdue')) then
    return jsonb_build_object('ok', false, 'reason', 'journey_active');
  end if;
  update public.share_sessions set stopped_at = coalesce(stopped_at, now()) where id = s.id;
  update public.share_tokens set expires_at = now() where session_id = s.id and (expires_at is null or expires_at > now());
  if s.stopped_at is null and s.purpose = 'manual' then
    for c in select t.* from public.trusted_contacts t join public.share_recipients r on r.contact_id = t.id where r.session_id = s.id loop
      perform private.queue_for_contact(uid, 'share_stopped', c, null, null, s.id, null, 0, false);
    end loop;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- "Who can see me right now" with one-tap revoke.
create or replace function public.my_viewers() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('token_id', st.id, 'contact_name', c.name, 'purpose', s.purpose,
      'since', s.started_at, 'expires_at', coalesce(st.expires_at, s.expires_at), 'session_id', s.id,
      'opened', st.first_opened_at is not null) order by s.started_at), '[]'::jsonb)
  from public.share_tokens st join public.share_sessions s on s.id = st.session_id
  join public.trusted_contacts c on c.id = st.contact_id
  where s.user_id = auth.uid() and st.revoked_at is null and (st.expires_at is null or st.expires_at > now())
$$;

create or replace function public.revoke_viewer(p_token_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid();
begin
  update public.share_tokens st set revoked_at = now() from public.share_sessions s
    where st.id = p_token_id and s.id = st.session_id and s.user_id = uid;
  return jsonb_build_object('ok', found);
end $$;

-- Journeys (F6) ----------------------------------------------------------------------------------
create or replace function public.journey_start(p_destination text, p_lat double precision, p_lng double precision,
  p_due_at timestamptz, p_grace_s int, p_contact_ids uuid[], p_share boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid(); jid uuid; sid uuid; c public.trusted_contacts; n int := 0;
begin
  if p_due_at <= now() + interval '1 minute' or p_due_at > now() + interval '24 hours' then raise exception 'RAKSHA_BAD_DUE'; end if;
  if coalesce(array_length(p_contact_ids, 1), 0) = 0 then raise exception 'RAKSHA_NO_RECIPIENTS'; end if;
  if exists (select 1 from public.journeys where user_id = uid and status in ('active','overdue')) then raise exception 'RAKSHA_JOURNEY_OPEN'; end if;
  insert into public.share_sessions(user_id, purpose, expires_at)
    values (uid, 'journey', p_due_at + interval '2 hours') returning id into sid;
  insert into public.journeys(user_id, destination_label, destination, due_at, grace_s, share_session_id)
    values (uid, p_destination,
      case when p_lat is null then null else extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography end,
      p_due_at, coalesce(p_grace_s, 300), sid) returning id into jid;
  for c in select * from public.trusted_contacts where user_id = uid and status = 'verified' and id = any(p_contact_ids) loop
    insert into public.journey_contacts(journey_id, contact_id) values (jid, c.id);
    perform private.ensure_token(sid, c.id);
    if p_share then n := n + private.queue_for_contact(uid, 'share_started', c, null, jid, sid, null, 0, false); end if;
  end loop;
  return jsonb_build_object('journey_id', jid, 'share_session_id', sid, 'queued', n);
end $$;

create or replace function public.journey_checkin(p_journey uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid(); j public.journeys;
begin
  select * into j from public.journeys where id = p_journey and user_id = uid for update;
  if j.id is null then raise exception 'RAKSHA_NOT_FOUND'; end if;
  if j.status = 'alerted' then return jsonb_build_object('ok', false, 'reason', 'alert_sent', 'incident_id', j.incident_id); end if;
  if j.status not in ('active','overdue') then return jsonb_build_object('ok', true); end if;
  update public.journeys set status = 'completed', completed_at = now() where id = j.id;
  update public.share_sessions set stopped_at = now() where id = j.share_session_id and stopped_at is null;
  update public.share_tokens set expires_at = now() where session_id = j.share_session_id;
  update public.notifications set status = 'skipped' where journey_id = j.id and status in ('queued','retry') and kind = 'journey_prompt';
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.journey_extend(p_journey uuid, p_minutes int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid(); j public.journeys;
begin
  if p_minutes not between 5 and 240 then raise exception 'RAKSHA_BAD_DURATION'; end if;
  select * into j from public.journeys where id = p_journey and user_id = uid for update;
  if j.id is null or j.status not in ('active','overdue') then return jsonb_build_object('ok', false); end if;
  update public.journeys set status = 'active', grace_until = null,
    due_at = greatest(due_at, now()) + make_interval(mins => p_minutes) where id = j.id;
  update public.share_sessions set expires_at = greatest(expires_at, now()) + make_interval(mins => p_minutes)
    where id = j.share_session_id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.journey_cancel(p_journey uuid, p_pin text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid(); j public.journeys; chk text;
begin
  select * into j from public.journeys where id = p_journey and user_id = uid for update;
  if j.id is null or j.status not in ('active','overdue') then return jsonb_build_object('ok', false); end if;
  chk := private.pin_check(uid, p_pin);
  if chk in ('wrong','locked') then return jsonb_build_object('ok', false, 'reason', 'wrong_pin'); end if;
  if chk = 'duress' then
    -- Looks cancelled to her; the server alerts her contacts at once.
    update public.journeys set due_at = now(), grace_until = now(), status = 'overdue' where id = j.id;
    return jsonb_build_object('ok', true);
  end if;
  update public.journeys set status = 'cancelled', completed_at = now() where id = j.id;
  update public.share_sessions set stopped_at = now() where id = j.share_session_id and stopped_at is null;
  update public.share_tokens set expires_at = now() where session_id = j.share_session_id;
  return jsonb_build_object('ok', true);
end $$;

-- Test alerts and predefined messages (F3, M6c) ---------------------------------------------------
create or replace function public.contact_test(p_contact uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid(); c public.trusted_contacts; n int;
begin
  select * into c from public.trusted_contacts where id = p_contact and user_id = uid and status = 'verified';
  if c.id is null then return jsonb_build_object('ok', false, 'reason', 'not_verified'); end if;
  if not private.rate_ok('test:' || uid, 3600, 10) then return jsonb_build_object('ok', false, 'reason', 'rate_limited'); end if;
  n := private.queue_for_contact(uid, 'test', c, null, null, null, null, (extract(epoch from now())::int / 10), true);
  return jsonb_build_object('ok', n > 0, 'queued', n, 'reason', case when n = 0 then 'no_live_channel' end);
end $$;

create or replace function public.message_send(p_body text, p_contact_ids uuid[], p_include_location boolean,
  p_lat double precision default null, p_lng double precision default null, p_accuracy real default null, p_fix_at timestamptz default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid(); mid uuid; c public.trusted_contacts; n int := 0;
begin
  if not private.rate_ok('msg:' || uid, 3600, 20) then return jsonb_build_object('ok', false, 'reason', 'rate_limited'); end if;
  insert into public.messages(user_id, body, include_location, point, accuracy_m, fix_at)
    values (uid, p_body, p_include_location,
      case when p_include_location and p_lat is not null then extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography end,
      p_accuracy, p_fix_at) returning id into mid;
  for c in select * from public.trusted_contacts where user_id = uid and status = 'verified' and id = any(p_contact_ids) loop
    n := n + private.queue_for_contact(uid, 'message', c, null, null, null, mid, 0, false);
  end loop;
  return jsonb_build_object('ok', n > 0, 'message_id', mid, 'queued', n);
end $$;

create or replace function public.message_status(p_message uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('contact_name', c.name, 'channel', n.channel, 'status', n.status,
     'accepted_at', n.accepted_at, 'delivered_at', n.delivered_at, 'last_error', n.last_error)), '[]'::jsonb)
  from public.notifications n join public.trusted_contacts c on c.id = n.contact_id
  where n.message_id = p_message and n.user_id = auth.uid()
$$;

create or replace function public.contact_test_status(p_contact uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('channel', n.channel, 'status', n.status, 'created_at', n.created_at,
     'accepted_at', n.accepted_at, 'delivered_at', n.delivered_at, 'last_error', n.last_error) order by n.created_at desc), '[]'::jsonb)
  from (select * from public.notifications where contact_id = p_contact and user_id = auth.uid() and kind = 'test'
        order by created_at desc limit 6) n
$$;

-- Emergency card (M6a) ------------------------------------------------------------------------------
create or replace function private.encrypt(t text) returns bytea language sql stable security definer set search_path = '' as
$$ select case when nullif(t, '') is null then null else extensions.pgp_sym_encrypt(t, private.secret('card_key')) end $$;

create or replace function public.card_get() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := private.require_uid(); r public.emergency_cards;
begin
  select * into r from public.emergency_cards where user_id = uid;
  if r.user_id is null then return null; end if;
  return jsonb_build_object('blood_group', r.blood_group, 'allergies', private.decrypt(r.allergies_enc),
    'conditions', private.decrypt(r.conditions_enc), 'medicines', private.decrypt(r.medicines_enc),
    'notes', private.decrypt(r.notes_enc), 'updated_at', r.updated_at,
    'share_during_sos', (select share_card_during_sos from public.preferences where user_id = uid));
end $$;

create or replace function public.card_save(p_blood text, p_allergies text, p_conditions text, p_medicines text, p_notes text, p_share boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid(); cid uuid;
begin
  if char_length(coalesce(p_allergies,'') || coalesce(p_conditions,'') || coalesce(p_medicines,'') || coalesce(p_notes,'')) > 2000 then
    raise exception 'RAKSHA_TOO_LONG';
  end if;
  if p_share then
    insert into public.consents(user_id, purpose, version) values (uid, 'emergency_card', '2026-12-v1') returning id into cid;
  else
    update public.consents set withdrawn_at = now() where user_id = uid and purpose = 'emergency_card' and withdrawn_at is null;
  end if;
  insert into public.emergency_cards(user_id, blood_group, allergies_enc, conditions_enc, medicines_enc, notes_enc, consent_id, updated_at)
    values (uid, nullif(p_blood,''), private.encrypt(p_allergies), private.encrypt(p_conditions), private.encrypt(p_medicines),
            private.encrypt(p_notes), cid, now())
    on conflict (user_id) do update set blood_group = excluded.blood_group, allergies_enc = excluded.allergies_enc,
      conditions_enc = excluded.conditions_enc, medicines_enc = excluded.medicines_enc, notes_enc = excluded.notes_enc,
      consent_id = coalesce(excluded.consent_id, public.emergency_cards.consent_id), updated_at = now();
  update public.preferences set share_card_during_sos = coalesce(p_share, false) where user_id = uid;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.card_delete() returns void language sql security definer set search_path = '' as $$
  delete from public.emergency_cards where user_id = auth.uid();
  update public.preferences set share_card_during_sos = false where user_id = auth.uid();
$$;

-- Readiness (F5) ------------------------------------------------------------------------------------
create or replace function public.readiness() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'verified_contacts', (select count(*) from public.trusted_contacts where user_id = auth.uid() and status = 'verified'),
    'pending_contacts', (select count(*) from public.trusted_contacts where user_id = auth.uid() and status = 'pending'),
    'contacts_with_live_channel', (select count(*) from public.trusted_contacts t where t.user_id = auth.uid() and t.status = 'verified'
        and (t.telegram_chat_id is not null or exists (select 1 from public.push_subscriptions p where p.contact_id = t.id))),
    'failing_channels', (select count(*) from public.contact_channels cc join public.trusted_contacts t on t.id = cc.contact_id
        where t.user_id = auth.uid() and cc.health = 'failing'),
    'has_pin', exists (select 1 from private.pins where user_id = auth.uid()),
    'own_push', exists (select 1 from public.push_subscriptions where user_id = auth.uid()),
    'last_drill_at', (select max(started_at) from public.incidents where user_id = auth.uid() and is_test),
    'phone_set', (select phone_e164 is not null from public.profiles where user_id = auth.uid()),
    'dispatcher_last_run', (select last_run_at from public.job_heartbeats where job = 'dispatch'),
    'server_now', now())
$$;
