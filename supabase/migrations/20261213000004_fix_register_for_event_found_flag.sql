-- Fix PL/pgSQL FOUND overwrite caused by intermediate SELECT count(*) in register_for_event
create or replace function public.register_for_event(
  p_event_id uuid,
  p_note text default ''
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
      registered_at = now(),
      cancelled_at = null
    where id = v_existing.id
    returning * into v_result;
  else
    insert into public.registrations (event_id, user_id, status, waitlist_position, note)
    values (p_event_id, v_user_id, v_new_status, v_wait_pos, coalesce(p_note, ''))
    returning * into v_result;
  end if;

  return v_result;
end;
$$;
