-- Editorial Events Showcase: structured event taxonomy, dossier JSONB, registration modes,
-- and structured team/individual registration payloads (backward compatible with body_md & RPCs).

alter table public.events
  add column if not exists event_type text not null default 'hands_on_workshop',
  add column if not exists category_track text not null default 'General Technology',
  add column if not exists registration_mode text not null default 'individual',
  add column if not exists external_registration_url text,
  add column if not exists external_platform_name text not null default '',
  add column if not exists waitlist_enabled boolean not null default true,
  add column if not exists participation_mode text not null default 'solo',
  add column if not exists difficulty_level text not null default 'intermediate',
  add column if not exists team_min_size integer not null default 1,
  add column if not exists team_max_size integer not null default 4,
  add column if not exists track_options jsonb not null default '[]'::jsonb,
  add column if not exists dossier jsonb not null default '{}'::jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'events_registration_mode_chk'
  ) then
    alter table public.events
      add constraint events_registration_mode_chk
      check (registration_mode in ('individual', 'team', 'external', 'closed'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'events_participation_mode_chk'
  ) then
    alter table public.events
      add constraint events_participation_mode_chk
      check (participation_mode in ('solo', 'team', 'hybrid'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'events_difficulty_level_chk'
  ) then
    alter table public.events
      add constraint events_difficulty_level_chk
      check (difficulty_level in ('beginner', 'intermediate', 'advanced', 'all_levels'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'events_team_size_chk'
  ) then
    alter table public.events
      add constraint events_team_size_chk
      check (team_min_size >= 1 and team_max_size >= team_min_size and team_max_size <= 20);
  end if;
end $$;

create index if not exists events_category_type_idx
  on public.events (category_track, event_type, starts_at desc);

alter table public.registrations
  add column if not exists registration_payload jsonb not null default '{}'::jsonb;

-- Classify existing live rows gently while leaving body_md untouched for backward compatibility
update public.events
set
  event_type = case
    when slug = 'unlock-ai' then 'ai_ml_genai'
    when slug = 'unlock-ai-2' then 'agentic_ai_mcp'
    else event_type
  end,
  category_track = case
    when slug = 'unlock-ai' then 'AI & Generative AI'
    when slug = 'unlock-ai-2' then 'Agentic AI & Automation'
    else category_track
  end
where slug in ('unlock-ai', 'unlock-ai-2');

-- Upgrade register_for_event to validate registration modes, waitlist toggle, and store structured payloads
drop function if exists public.register_for_event(uuid, text);

create or replace function public.register_for_event(
  p_event_id uuid,
  p_note text default '',
  p_payload jsonb default '{}'::jsonb
)
returns public.registrations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_event public.events;
  v_existing public.registrations;
  v_confirmed bigint;
  v_next_wait integer;
  v_new_status public.registration_status;
  v_wait_pos integer;
  v_result public.registrations;
begin
  if v_user_id is null then
    raise exception 'Authentication required to register' using errcode = '42501';
  end if;

  select * into v_event
  from public.events
  where id = p_event_id
  for update;

  if v_event.id is null then
    raise exception 'Event not found' using errcode = 'P0002';
  end if;

  if v_event.status <> 'published' then
    raise exception 'Registrations are not open for this event' using errcode = 'P0001';
  end if;

  if v_event.registration_mode = 'closed' then
    raise exception 'Registrations are closed for this event' using errcode = 'P0001';
  end if;

  if v_event.registration_mode = 'external' then
    raise exception 'Registration for this event takes place via an external platform' using errcode = 'P0001';
  end if;

  if v_event.registration_deadline is not null and now() > v_event.registration_deadline then
    raise exception 'Registration deadline has passed' using errcode = 'P0001';
  end if;

  select * into v_existing
  from public.registrations
  where event_id = p_event_id and user_id = v_user_id
  for update;

  if v_existing.id is not null and v_existing.status <> 'cancelled' then
    return v_existing;
  end if;

  select count(*) into v_confirmed
  from public.registrations
  where event_id = p_event_id and status = 'confirmed';

  if v_confirmed < v_event.capacity then
    v_new_status := 'confirmed';
    v_wait_pos := null;
  else
    if not coalesce(v_event.waitlist_enabled, true) then
      raise exception 'Event capacity reached and waitlist is not enabled' using errcode = 'P0001';
    end if;

    select coalesce(max(waitlist_position), 0) + 1 into v_next_wait
    from public.registrations
    where event_id = p_event_id and status = 'waitlisted';

    v_new_status := 'waitlisted';
    v_wait_pos := v_next_wait;
  end if;

  if v_existing.id is not null then
    update public.registrations
    set
      status = v_new_status,
      waitlist_position = v_wait_pos,
      note = coalesce(p_note, ''),
      registration_payload = coalesce(p_payload, '{}'::jsonb),
      registered_at = now(),
      cancelled_at = null
    where id = v_existing.id
    returning * into v_result;
  else
    insert into public.registrations (
      event_id,
      user_id,
      status,
      waitlist_position,
      note,
      registration_payload
    )
    values (
      p_event_id,
      v_user_id,
      v_new_status,
      v_wait_pos,
      coalesce(p_note, ''),
      coalesce(p_payload, '{}'::jsonb)
    )
    returning * into v_result;
  end if;

  return v_result;
end;
$$;

revoke all on function public.register_for_event(uuid, text, jsonb) from public, anon;
grant execute on function public.register_for_event(uuid, text, jsonb) to authenticated;
