-- RAKSHA: "Who can see me" must not reveal a duress-masked alert. After a duress PIN the owner's screen shows
-- the alert as ended; listing the SOS viewers would contradict that in front of whoever forced the cancel.
-- Also excludes stopped and expired sessions explicitly.
create or replace function public.my_viewers() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('token_id', st.id, 'contact_name', c.name, 'purpose', s.purpose,
      'since', s.started_at, 'expires_at', coalesce(st.expires_at, s.expires_at), 'session_id', s.id,
      'opened', st.first_opened_at is not null) order by s.started_at), '[]'::jsonb)
  from public.share_tokens st join public.share_sessions s on s.id = st.session_id
  join public.trusted_contacts c on c.id = st.contact_id
  where s.user_id = auth.uid() and st.revoked_at is null and (st.expires_at is null or st.expires_at > now())
    and s.stopped_at is null and (s.expires_at is null or s.expires_at > now())
    and not exists (select 1 from public.incidents i where i.share_session_id = s.id and i.duress and i.status in ('active','acknowledged'))
$$;
