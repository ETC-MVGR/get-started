-- Phase 1 Foundation: events, registrations (capacity + atomic waitlist), media_assets, site_settings, audit_log, storage

-- 1. Enums
do $$ begin
  create type public.event_status as enum ('draft', 'published', 'archived');
exception
  when duplicate_object then null;
end $$;

do $$ begin
  create type public.registration_status as enum ('confirmed', 'waitlisted', 'cancelled');
exception
  when duplicate_object then null;
end $$;

-- 2. Role helpers (SECURITY DEFINER avoids recursive RLS lookups on profiles)
create or replace function public.current_app_role()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select role from public.profiles where id = auth.uid()),
    'candidate'::public.app_role
  );
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('mentor', 'admin')
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

revoke all on function public.current_app_role() from public;
grant execute on function public.current_app_role() to authenticated;
revoke all on function public.is_staff() from public;
grant execute on function public.is_staff() to authenticated, anon;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated, anon;

-- Allow staff (mentors & admins) to read attendee profiles for event management
drop policy if exists "profiles_select_staff" on public.profiles;
create policy "profiles_select_staff"
  on public.profiles
  for select
  to authenticated
  using (public.is_staff());

-- 3. Events table
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  title text not null check (char_length(trim(title)) >= 3),
  summary text not null default '',
  body_md text not null default '',
  cover_image_url text,
  venue text not null default '',
  starts_at timestamptz not null,
  ends_at timestamptz,
  registration_deadline timestamptz,
  capacity integer not null default 50 check (capacity >= 1 and capacity <= 5000),
  status public.event_status not null default 'draft',
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint events_ends_after_start check (ends_at is null or ends_at >= starts_at)
);

create index if not exists events_status_starts_idx on public.events (status, starts_at asc);

alter table public.events enable row level security;

revoke all on table public.events from anon, authenticated;
grant select on table public.events to anon, authenticated;
grant insert, update, delete on table public.events to authenticated;

drop policy if exists "events_select_published_or_staff" on public.events;
create policy "events_select_published_or_staff"
  on public.events
  for select
  to anon, authenticated
  using (status = 'published' or public.is_staff());

drop policy if exists "events_insert_admin" on public.events;
create policy "events_insert_admin"
  on public.events
  for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "events_update_admin" on public.events;
create policy "events_update_admin"
  on public.events
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "events_delete_admin" on public.events;
create policy "events_delete_admin"
  on public.events
  for delete
  to authenticated
  using (public.is_admin());

drop trigger if exists events_set_updated_at on public.events;
create trigger events_set_updated_at
  before update on public.events
  for each row
  execute function public.set_updated_at();

-- 4. Registrations table
create table if not exists public.registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  status public.registration_status not null default 'confirmed',
  waitlist_position integer check (waitlist_position is null or waitlist_position > 0),
  note text not null default '',
  registered_at timestamptz not null default now(),
  cancelled_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint registrations_unique_user_event unique (event_id, user_id)
);

create index if not exists registrations_event_status_idx
  on public.registrations (event_id, status, waitlist_position, registered_at);
create index if not exists registrations_user_idx
  on public.registrations (user_id, registered_at desc);

alter table public.registrations enable row level security;

-- Force mutations through transactional RPCs to guarantee capacity & waitlist integrity
revoke all on table public.registrations from anon, authenticated;
grant select on table public.registrations to authenticated;

drop policy if exists "registrations_select_own_or_staff" on public.registrations;
create policy "registrations_select_own_or_staff"
  on public.registrations
  for select
  to authenticated
  using ((select auth.uid()) = user_id or public.is_staff());

drop trigger if exists registrations_set_updated_at on public.registrations;
create trigger registrations_set_updated_at
  before update on public.registrations
  for each row
  execute function public.set_updated_at();

-- 5. Safe aggregate event seat count RPC (zero user PII exposed)
create or replace function public.get_event_counts()
returns table (
  event_id uuid,
  confirmed_count bigint,
  waitlisted_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    e.id as event_id,
    count(r.id) filter (where r.status = 'confirmed') as confirmed_count,
    count(r.id) filter (where r.status = 'waitlisted') as waitlisted_count
  from public.events e
  left join public.registrations r on r.event_id = e.id
  where e.status = 'published' or public.is_staff()
  group by e.id;
$$;

revoke all on function public.get_event_counts() from public;
grant execute on function public.get_event_counts() to anon, authenticated;

-- 6. Transactional registration & waitlist promotion RPCs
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

  if not found then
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

  if found and v_existing.status <> 'cancelled' then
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

  if found then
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

create or replace function public.cancel_registration(p_event_id uuid)
returns public.registrations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_event public.events;
  v_existing public.registrations;
  v_was_confirmed boolean := false;
  v_confirmed_after bigint;
  v_promote_id uuid;
  v_result public.registrations;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select * into v_event
  from public.events
  where id = p_event_id
  for update;

  if not found then
    raise exception 'Event not found' using errcode = 'P0002';
  end if;

  select * into v_existing
  from public.registrations
  where event_id = p_event_id and user_id = v_user_id
  for update;

  if not found then
    raise exception 'No registration found for this event' using errcode = 'P0002';
  end if;

  v_was_confirmed := (v_existing.status = 'confirmed');

  update public.registrations
  set
    status = 'cancelled',
    waitlist_position = null,
    cancelled_at = now()
  where id = v_existing.id
  returning * into v_result;

  if v_was_confirmed then
    select count(*) into v_confirmed_after
    from public.registrations
    where event_id = p_event_id and status = 'confirmed';

    if v_confirmed_after < v_event.capacity then
      select id into v_promote_id
      from public.registrations
      where event_id = p_event_id and status = 'waitlisted'
      order by waitlist_position asc nulls last, registered_at asc
      limit 1
      for update;

      if v_promote_id is not null then
        update public.registrations
        set status = 'confirmed', waitlist_position = null
        where id = v_promote_id;

        -- Compact waitlist numbers cleanly
        with ranked as (
          select id, row_number() over (order by waitlist_position asc nulls last, registered_at asc) as pos
          from public.registrations
          where event_id = p_event_id and status = 'waitlisted'
        )
        update public.registrations r
        set waitlist_position = ranked.pos
        from ranked
        where r.id = ranked.id;
      end if;
    end if;
  elsif v_existing.status = 'waitlisted' then
    with ranked as (
      select id, row_number() over (order by waitlist_position asc nulls last, registered_at asc) as pos
      from public.registrations
      where event_id = p_event_id and status = 'waitlisted'
    )
    update public.registrations r
    set waitlist_position = ranked.pos
    from ranked
    where r.id = ranked.id;
  end if;

  return v_result;
end;
$$;

revoke all on function public.register_for_event(uuid, text) from public;
grant execute on function public.register_for_event(uuid, text) to authenticated;
revoke all on function public.cancel_registration(uuid) from public;
grant execute on function public.cancel_registration(uuid) to authenticated;

-- 7. Media assets
create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  bucket_path text not null unique,
  public_url text not null,
  alt_text text not null default '',
  width integer check (width is null or width > 0),
  height integer check (height is null or height > 0),
  bytes integer check (bytes is null or bytes > 0),
  mime_type text not null default 'image/webp',
  uploaded_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

alter table public.media_assets enable row level security;

revoke all on table public.media_assets from anon, authenticated;
grant select on table public.media_assets to anon, authenticated;
grant insert, update, delete on table public.media_assets to authenticated;

drop policy if exists "media_assets_select_all" on public.media_assets;
create policy "media_assets_select_all"
  on public.media_assets
  for select
  to anon, authenticated
  using (true);

drop policy if exists "media_assets_write_staff" on public.media_assets;
create policy "media_assets_write_staff"
  on public.media_assets
  for all
  to authenticated
  using (public.is_staff())
  with check (public.is_staff());

-- 8. Site settings
create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_by uuid references public.profiles(id) on delete set null default auth.uid(),
  updated_at timestamptz not null default now()
);

alter table public.site_settings enable row level security;

revoke all on table public.site_settings from anon, authenticated;
grant select on table public.site_settings to anon, authenticated;
grant insert, update, delete on table public.site_settings to authenticated;

drop policy if exists "site_settings_select_all" on public.site_settings;
create policy "site_settings_select_all"
  on public.site_settings
  for select
  to anon, authenticated
  using (true);

drop policy if exists "site_settings_write_admin" on public.site_settings;
create policy "site_settings_write_admin"
  on public.site_settings
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop trigger if exists site_settings_set_updated_at on public.site_settings;
create trigger site_settings_set_updated_at
  before update on public.site_settings
  for each row
  execute function public.set_updated_at();

-- 9. Append-only audit log
create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists audit_log_created_idx on public.audit_log (created_at desc);

alter table public.audit_log enable row level security;

revoke all on table public.audit_log from anon, authenticated;
grant select on table public.audit_log to authenticated;

drop policy if exists "audit_log_select_admin" on public.audit_log;
create policy "audit_log_select_admin"
  on public.audit_log
  for select
  to authenticated
  using (public.is_admin());

-- Automatic audit logging trigger on events
create or replace function public.audit_event_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_action text;
  v_entity_id text;
  v_meta jsonb;
begin
  if tg_op = 'INSERT' then
    v_action := 'event.created';
    v_entity_id := new.id::text;
    v_meta := jsonb_build_object('slug', new.slug, 'title', new.title, 'status', new.status, 'capacity', new.capacity);
  elsif tg_op = 'UPDATE' then
    v_action := case
      when old.status <> new.status and new.status = 'published' then 'event.published'
      when old.status <> new.status and new.status = 'archived' then 'event.archived'
      else 'event.updated'
    end;
    v_entity_id := new.id::text;
    v_meta := jsonb_build_object('slug', new.slug, 'title', new.title, 'from_status', old.status, 'to_status', new.status);
  else
    v_action := 'event.deleted';
    v_entity_id := old.id::text;
    v_meta := jsonb_build_object('slug', old.slug, 'title', old.title);
  end if;

  insert into public.audit_log (actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), v_action, 'event', v_entity_id, v_meta);

  return coalesce(new, old);
end;
$$;

revoke all on function public.audit_event_changes() from public;

drop trigger if exists events_audit_trigger on public.events;
create trigger events_audit_trigger
  after insert or update or delete on public.events
  for each row
  execute function public.audit_event_changes();

-- 10. Storage bucket + policies for compressed WebP media
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'public-media',
  'public-media',
  true,
  2097152,
  array['image/webp', 'image/avif', 'image/png', 'image/jpeg']
)
on conflict (id) do update
  set
    public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "public_media_read" on storage.objects;
create policy "public_media_read"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'public-media');

drop policy if exists "public_media_insert_staff" on storage.objects;
create policy "public_media_insert_staff"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'public-media' and public.is_staff());

drop policy if exists "public_media_update_staff" on storage.objects;
create policy "public_media_update_staff"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'public-media' and public.is_staff())
  with check (bucket_id = 'public-media' and public.is_staff());

drop policy if exists "public_media_delete_staff" on storage.objects;
create policy "public_media_delete_staff"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'public-media' and public.is_staff());
