-- Notifications table for admin-triggered broadcasts & automated alerts
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  link_url text not null default '/events',
  audience text not null default 'all',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists notifications_created_at_idx on public.notifications (created_at desc);

alter table public.notifications enable row level security;

revoke all on table public.notifications from anon, authenticated;
grant select on table public.notifications to authenticated;
grant insert, delete on table public.notifications to authenticated;

drop policy if exists "notifications_select_authenticated" on public.notifications;
create policy "notifications_select_authenticated"
  on public.notifications
  for select
  to authenticated
  using (true);

drop policy if exists "notifications_insert_staff" on public.notifications;
create policy "notifications_insert_staff"
  on public.notifications
  for insert
  to authenticated
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role in ('admin', 'mentor')
    )
  );

drop policy if exists "notifications_delete_staff" on public.notifications;
create policy "notifications_delete_staff"
  on public.notifications
  for delete
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role in ('admin', 'mentor')
    )
  );

-- Enable realtime broadcasts for live APK & Web delivery
do $$ begin
  alter publication supabase_realtime add table public.notifications;
exception
  when duplicate_object then null;
end $$;
