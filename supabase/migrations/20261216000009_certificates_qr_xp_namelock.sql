-- Migration 09: Certificates (QR Templates & Issued Credentials),
-- Profile Name Lock after download, EXP Ledger, and Notification Style Columns

-- 1. Notification styling & reminder columns
alter table public.notifications
  add column if not exists style text not null default 'compact',
  add column if not exists image_url text,
  add column if not exists repeat_minutes integer not null default 0;

-- 2. Profile name lock columns & enforcement trigger
alter table public.profiles
  add column if not exists name_locked boolean not null default false,
  add column if not exists name_locked_at timestamptz;

create or replace function public.enforce_profile_name_lock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_is_admin boolean := false;
begin
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'admin'
  ) into actor_is_admin;

  -- Non-admins cannot unlock name_locked once locked
  if old.name_locked = true and new.name_locked = false and not actor_is_admin then
    raise exception 'Only an ETC admin can unlock a verified certificate name.';
  end if;

  -- Non-admins cannot edit their name once locked by certificate download
  if old.name_locked = true and (new.name is distinct from old.name) and not actor_is_admin then
    raise exception 'Name is locked after certificate download. Contact an ETC admin to update it.';
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_enforce_name_lock on public.profiles;
create trigger profiles_enforce_name_lock
  before update on public.profiles
  for each row
  execute function public.enforce_profile_name_lock();

drop policy if exists "profiles_admin_update_all" on public.profiles;
create policy "profiles_admin_update_all"
  on public.profiles
  for update
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'admin'
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'admin'
    )
  );

-- 3. Certificate Templates table (custom club designs + draggable mask coordinates)
create table if not exists public.certificate_templates (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references public.events(id) on delete set null,
  title text not null,
  template_image_url text not null,
  image_width integer not null default 1600,
  image_height integer not null default 1131,
  name_box jsonb not null default '{"x":0.2,"y":0.44,"w":0.6,"h":0.1,"fontSize":46,"color":"#161513","align":"center"}'::jsonb,
  qr_box jsonb not null default '{"x":0.78,"y":0.72,"w":0.14,"h":0.19}'::jsonb,
  serial_box jsonb not null default '{"x":0.74,"y":0.92,"w":0.22,"h":0.04,"fontSize":16,"color":"#5c5850"}'::jsonb,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists certificate_templates_event_idx on public.certificate_templates (event_id);

drop trigger if exists certificate_templates_set_updated_at on public.certificate_templates;
create trigger certificate_templates_set_updated_at
  before update on public.certificate_templates
  for each row
  execute function public.set_updated_at();

alter table public.certificate_templates enable row level security;

revoke all on table public.certificate_templates from anon, authenticated;
grant select on table public.certificate_templates to authenticated;
grant insert, update, delete on table public.certificate_templates to authenticated;

drop policy if exists "certificate_templates_select_auth" on public.certificate_templates;
create policy "certificate_templates_select_auth"
  on public.certificate_templates
  for select
  to authenticated
  using (true);

drop policy if exists "certificate_templates_write_staff" on public.certificate_templates;
create policy "certificate_templates_write_staff"
  on public.certificate_templates
  for all
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role in ('admin', 'mentor')
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role in ('admin', 'mentor')
    )
  );

-- 4. Issued Certificates table
create table if not exists public.certificates (
  id uuid primary key default gen_random_uuid(),
  serial text unique not null,
  template_id uuid not null references public.certificate_templates(id) on delete restrict,
  event_id uuid references public.events(id) on delete set null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  recipient_name text not null,
  issued_by uuid references public.profiles(id) on delete set null,
  issued_at timestamptz not null default now(),
  downloaded_at timestamptz,
  revoked_at timestamptz
);

create index if not exists certificates_user_idx on public.certificates (user_id, issued_at desc);
create index if not exists certificates_event_idx on public.certificates (event_id);
create unique index if not exists certificates_event_user_active_uidx
  on public.certificates (event_id, user_id)
  where event_id is not null and revoked_at is null;

alter table public.certificates enable row level security;

revoke all on table public.certificates from anon, authenticated;
grant select on table public.certificates to authenticated;
grant insert, update, delete on table public.certificates to authenticated;

drop policy if exists "certificates_select_own_or_staff" on public.certificates;
create policy "certificates_select_own_or_staff"
  on public.certificates
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role in ('admin', 'mentor')
    )
  );

drop policy if exists "certificates_write_staff" on public.certificates;
create policy "certificates_write_staff"
  on public.certificates
  for all
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role in ('admin', 'mentor')
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role in ('admin', 'mentor')
    )
  );

-- 5. Public QR Certificate Verification RPC (callable by anon & authenticated)
create or replace function public.verify_certificate(p_serial text)
returns table (
  found boolean,
  serial text,
  recipient_name text,
  event_title text,
  event_date timestamptz,
  issued_at timestamptz,
  revoked_at timestamptz,
  template_title text
)
language sql
security definer
set search_path = ''
as $$
  select
    true as found,
    c.serial,
    coalesce(nullif(trim(p.name), ''), c.recipient_name) as recipient_name,
    coalesce(e.title, ct.title, 'ETC Campus Credential') as event_title,
    e.starts_at as event_date,
    c.issued_at,
    c.revoked_at,
    ct.title as template_title
  from public.certificates c
  join public.certificate_templates ct on ct.id = c.template_id
  left join public.events e on e.id = c.event_id
  left join public.profiles p on p.id = c.user_id
  where upper(trim(c.serial)) = upper(trim(coalesce(p_serial, '')))
  limit 1;
$$;

revoke all on function public.verify_certificate(text) from public;
grant execute on function public.verify_certificate(text) to anon, authenticated;

-- 6. Certificate Download + Permanent Student Name Lock RPC
create or replace function public.mark_certificate_downloaded(p_certificate_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_cert public.certificates%rowtype;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  select * into v_cert
  from public.certificates
  where id = p_certificate_id and user_id = v_uid;

  if not found then
    raise exception 'Certificate not found for current user.';
  end if;

  update public.certificates
  set downloaded_at = coalesce(downloaded_at, now())
  where id = p_certificate_id;

  update public.profiles
  set
    name_locked = true,
    name_locked_at = coalesce(name_locked_at, now())
  where id = v_uid;

  return jsonb_build_object(
    'certificate_id', p_certificate_id,
    'name_locked', true
  );
end;
$$;

revoke all on function public.mark_certificate_downloaded(uuid) from public;
grant execute on function public.mark_certificate_downloaded(uuid) to authenticated;

-- 7. EXP / Experience Points Ledger
create table if not exists public.xp_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  event_id uuid references public.events(id) on delete set null,
  submission_id uuid references public.submissions(id) on delete set null,
  source_type text not null check (source_type in ('event_attendance', 'submission_approved', 'winner_bonus', 'admin_award')),
  points integer not null check (points <> 0),
  reason text not null,
  awarded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists xp_ledger_user_idx on public.xp_ledger (user_id, created_at desc);
create unique index if not exists xp_ledger_attendance_uidx
  on public.xp_ledger (user_id, event_id, source_type)
  where event_id is not null and source_type = 'event_attendance';
create unique index if not exists xp_ledger_submission_uidx
  on public.xp_ledger (user_id, submission_id, source_type)
  where submission_id is not null and source_type = 'submission_approved';

alter table public.xp_ledger enable row level security;

revoke all on table public.xp_ledger from anon, authenticated;
grant select on table public.xp_ledger to authenticated;
grant insert, delete on table public.xp_ledger to authenticated;

drop policy if exists "xp_ledger_select_own_or_staff" on public.xp_ledger;
create policy "xp_ledger_select_own_or_staff"
  on public.xp_ledger
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role in ('admin', 'mentor')
    )
  );

drop policy if exists "xp_ledger_write_staff" on public.xp_ledger;
create policy "xp_ledger_write_staff"
  on public.xp_ledger
  for all
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role in ('admin', 'mentor')
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role in ('admin', 'mentor')
    )
  );

-- 8. Storage Bucket for Admin Certificate Templates
insert into storage.buckets (id, name, public)
values ('certificate-templates', 'certificate-templates', true)
on conflict (id) do nothing;

drop policy if exists "certificate_templates_public_read" on storage.objects;
create policy "certificate_templates_public_read"
  on storage.objects
  for select
  to public
  using (bucket_id = 'certificate-templates');

drop policy if exists "certificate_templates_staff_write" on storage.objects;
create policy "certificate_templates_staff_write"
  on storage.objects
  for all
  to authenticated
  using (
    bucket_id = 'certificate-templates'
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role in ('admin', 'mentor')
    )
  )
  with check (
    bucket_id = 'certificate-templates'
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role in ('admin', 'mentor')
    )
  );
