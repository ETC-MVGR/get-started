-- Explicit RLS & transactional capacity/waitlist tests (rolled back cleanly)
begin;

insert into auth.users (id, email, raw_user_meta_data, aud, role)
values
  ('11111111-1111-1111-1111-111111111111', 'rls_cand1@etc.local', '{"name":"Cand One"}', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 'rls_cand2@etc.local', '{"name":"Cand Two"}', 'authenticated', 'authenticated'),
  ('33333333-3333-3333-3333-333333333333', 'rls_admin@etc.local', '{"name":"Admin One"}', 'authenticated', 'authenticated');

update public.profiles set role = 'admin' where id = '33333333-3333-3333-3333-333333333333';

do $$
declare
  v_pub_cnt int;
  v_draft_cnt int;
  v_audit_cnt int;
  v_reg1 public.registrations;
  v_reg2 public.registrations;
  v_cancel public.registrations;
  v_promoted_status public.registration_status;
  v_promoted_pos integer;
  v_other_cnt int;
begin
  perform set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
  set local role authenticated;

  insert into public.events (id, slug, title, starts_at, capacity, status)
  values
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'rls-open-workshop', 'Open Workshop', now() + interval '3 days', 1, 'published'),
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'rls-secret-draft', 'Secret Draft', now() + interval '7 days', 25, 'draft');

  select count(*) into v_audit_cnt from public.audit_log
  where entity_id in ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2');
  if v_audit_cnt <> 2 then
    raise exception 'Expected 2 audit_log rows, got %', v_audit_cnt;
  end if;

  reset role;
  perform set_config('request.jwt.claims', '{}', true);
  set local role anon;

  select count(*) into v_pub_cnt from public.events where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1';
  select count(*) into v_draft_cnt from public.events where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2';
  if v_pub_cnt <> 1 or v_draft_cnt <> 0 then
    raise exception 'Anon visibility check failed (pub=%, draft=%)', v_pub_cnt, v_draft_cnt;
  end if;

  begin
    insert into public.events (slug, title, starts_at) values ('anon-hack', 'Hack', now());
    raise exception 'Anon insert into events should fail';
  exception when insufficient_privilege then null;
  end;

  begin
    perform count(*) from public.registrations;
    raise exception 'Anon select on registrations should fail';
  exception when insufficient_privilege then null;
  end;

  begin
    perform count(*) from public.audit_log;
    raise exception 'Anon select on audit_log should fail';
  exception when insufficient_privilege then null;
  end;

  reset role;
  perform set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
  set local role authenticated;

  select count(*) into v_draft_cnt from public.events where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2';
  if v_draft_cnt <> 0 then
    raise exception 'Candidate must not see draft events';
  end if;

  begin
    insert into public.events (slug, title, starts_at) values ('cand-hack', 'Hack', now());
    raise exception 'Candidate insert into events must fail';
  exception when insufficient_privilege then null;
  end;

  select * into v_reg1 from public.register_for_event('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', '');
  if v_reg1.status <> 'confirmed' or v_reg1.waitlist_position is not null then
    raise exception 'First candidate should be confirmed, got % (pos=%)', v_reg1.status, v_reg1.waitlist_position;
  end if;

  perform set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
  select count(*) into v_other_cnt from public.registrations where user_id = '11111111-1111-1111-1111-111111111111';
  if v_other_cnt <> 0 then
    raise exception 'Candidate 2 must not see Candidate 1 registration';
  end if;

  select * into v_reg2 from public.register_for_event('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', '');
  if v_reg2.status <> 'waitlisted' or v_reg2.waitlist_position <> 1 then
    raise exception 'Second candidate should be waitlisted pos=1, got % pos=%', v_reg2.status, v_reg2.waitlist_position;
  end if;

  perform set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
  select * into v_cancel from public.cancel_registration('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1');
  if v_cancel.status <> 'cancelled' then
    raise exception 'Cancel did not set status cancelled';
  end if;

  perform set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
  select status, waitlist_position into v_promoted_status, v_promoted_pos
  from public.registrations
  where event_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1'
    and user_id = '22222222-2222-2222-2222-222222222222';

  if v_promoted_status <> 'confirmed' or v_promoted_pos is not null then
    raise exception 'Expected waitlisted candidate auto-promoted to confirmed, got status=% pos=%', v_promoted_status, v_promoted_pos;
  end if;

  reset role;
end $$;

select 'PHASE1_RLS_AND_WAITLIST_PASSED' as result;
rollback;
