-- Add relational parent link so multi-edition integrated events (e.g. Unlock AI -> Unlock AI 2.0)
-- preserve explicit series progression across Events, Workflows, and Admin CMS.
alter table public.events
  add column if not exists previous_event_id uuid references public.events(id) on delete set null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'events_previous_not_self'
  ) then
    alter table public.events
      add constraint events_previous_not_self check (previous_event_id is null or previous_event_id <> id);
  end if;
end $$;

create index if not exists events_previous_event_idx on public.events (previous_event_id);
