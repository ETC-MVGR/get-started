-- Phase 2 Teaching Loop: workflows, steps, progress, tasks, submissions, reviews, private submission storage

-- 1. Enums
do $$ begin
  create type public.task_type as enum ('code', 'docs', 'screenshots', 'links');
exception
  when duplicate_object then null;
end $$;

do $$ begin
  create type public.submission_status as enum ('submitted', 'in_review', 'approved', 'changes_requested');
exception
  when duplicate_object then null;
end $$;

-- 2. Workflows (post-event catch-up guides)
create table if not exists public.workflows (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references public.events(id) on delete set null,
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  title text not null check (char_length(trim(title)) >= 3),
  summary text not null default '',
  status public.event_status not null default 'draft',
  published_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists workflows_status_idx on public.workflows (status, published_at desc);

alter table public.workflows enable row level security;

revoke all on table public.workflows from anon, authenticated;
grant select on table public.workflows to anon, authenticated;
grant insert, update, delete on table public.workflows to authenticated;

drop policy if exists "workflows_select_published_or_staff" on public.workflows;
create policy "workflows_select_published_or_staff"
  on public.workflows
  for select
  to anon, authenticated
  using (status = 'published' or public.is_staff());

drop policy if exists "workflows_write_staff" on public.workflows;
create policy "workflows_write_staff"
  on public.workflows
  for all
  to authenticated
  using (public.is_staff())
  with check (public.is_staff());

drop trigger if exists workflows_set_updated_at on public.workflows;
create trigger workflows_set_updated_at
  before update on public.workflows
  for each row
  execute function public.set_updated_at();

-- 3. Workflow Steps (ordered per workflow)
create table if not exists public.steps (
  id uuid primary key default gen_random_uuid(),
  workflow_id uuid not null references public.workflows(id) on delete cascade,
  position integer not null check (position >= 1),
  title text not null check (char_length(trim(title)) >= 2),
  body_md text not null default '',
  image_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint steps_unique_position unique (workflow_id, position)
);

create index if not exists steps_workflow_pos_idx on public.steps (workflow_id, position asc);

alter table public.steps enable row level security;

revoke all on table public.steps from anon, authenticated;
grant select on table public.steps to anon, authenticated;
grant insert, update, delete on table public.steps to authenticated;

drop policy if exists "steps_select_visible_workflow" on public.steps;
create policy "steps_select_visible_workflow"
  on public.steps
  for select
  to anon, authenticated
  using (
    public.is_staff()
    or exists (
      select 1 from public.workflows w
      where w.id = workflow_id and w.status = 'published'
    )
  );

drop policy if exists "steps_write_staff" on public.steps;
create policy "steps_write_staff"
  on public.steps
  for all
  to authenticated
  using (public.is_staff())
  with check (public.is_staff());

drop trigger if exists steps_set_updated_at on public.steps;
create trigger steps_set_updated_at
  before update on public.steps
  for each row
  execute function public.set_updated_at();

-- 4. Per-User Step Progress
create table if not exists public.progress (
  id uuid primary key default gen_random_uuid(),
  step_id uuid not null references public.steps(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  completed_at timestamptz not null default now(),
  constraint progress_unique_user_step unique (step_id, user_id)
);

create index if not exists progress_user_idx on public.progress (user_id, completed_at desc);

alter table public.progress enable row level security;

revoke all on table public.progress from anon, authenticated;
grant select, insert, delete on table public.progress to authenticated;

drop policy if exists "progress_select_own_or_staff" on public.progress;
create policy "progress_select_own_or_staff"
  on public.progress
  for select
  to authenticated
  using ((select auth.uid()) = user_id or public.is_staff());

drop policy if exists "progress_insert_own" on public.progress;
create policy "progress_insert_own"
  on public.progress
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.steps s
      join public.workflows w on w.id = s.workflow_id
      where s.id = step_id and (w.status = 'published' or public.is_staff())
    )
  );

drop policy if exists "progress_delete_own" on public.progress;
create policy "progress_delete_own"
  on public.progress
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 5. Tasks (per workflow)
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  workflow_id uuid not null references public.workflows(id) on delete cascade,
  title text not null check (char_length(trim(title)) >= 2),
  description_md text not null default '',
  task_type public.task_type not null default 'links',
  rubric_md text not null default '',
  due_at timestamptz,
  required boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists tasks_workflow_idx on public.tasks (workflow_id, created_at asc);

alter table public.tasks enable row level security;

revoke all on table public.tasks from anon, authenticated;
grant select on table public.tasks to anon, authenticated;
grant insert, update, delete on table public.tasks to authenticated;

drop policy if exists "tasks_select_visible_workflow" on public.tasks;
create policy "tasks_select_visible_workflow"
  on public.tasks
  for select
  to anon, authenticated
  using (
    public.is_staff()
    or exists (
      select 1 from public.workflows w
      where w.id = workflow_id and w.status = 'published'
    )
  );

drop policy if exists "tasks_write_staff" on public.tasks;
create policy "tasks_write_staff"
  on public.tasks
  for all
  to authenticated
  using (public.is_staff())
  with check (public.is_staff());

drop trigger if exists tasks_set_updated_at on public.tasks;
create trigger tasks_set_updated_at
  before update on public.tasks
  for each row
  execute function public.set_updated_at();

-- 6. Submissions (candidate work: link, notes, and/or private uploaded file)
create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  content_url text,
  content_text text not null default '',
  storage_path text,
  mime_type text,
  bytes integer check (bytes is null or (bytes > 0 and bytes <= 5242880)),
  status public.submission_status not null default 'submitted',
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint submissions_unique_task_user unique (task_id, user_id),
  constraint submissions_has_payload check (
    nullif(trim(coalesce(content_url, '')), '') is not null
    or nullif(trim(content_text), '') is not null
    or nullif(trim(coalesce(storage_path, '')), '') is not null
  )
);

create index if not exists submissions_status_idx on public.submissions (status, submitted_at desc);
create index if not exists submissions_user_idx on public.submissions (user_id, submitted_at desc);

alter table public.submissions enable row level security;

-- Candidates cannot set submission.status directly (only mentors/admins via review_submission RPC)
revoke all on table public.submissions from anon, authenticated;
grant select on table public.submissions to authenticated;
grant insert (task_id, user_id, content_url, content_text, storage_path, mime_type, bytes)
  on table public.submissions to authenticated;
grant update (content_url, content_text, storage_path, mime_type, bytes)
  on table public.submissions to authenticated;

drop policy if exists "submissions_select_own_or_staff" on public.submissions;
create policy "submissions_select_own_or_staff"
  on public.submissions
  for select
  to authenticated
  using ((select auth.uid()) = user_id or public.is_staff());

drop policy if exists "submissions_insert_own" on public.submissions;
create policy "submissions_insert_own"
  on public.submissions
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and status = 'submitted'
    and exists (
      select 1
      from public.tasks t
      join public.workflows w on w.id = t.workflow_id
      where t.id = task_id and (w.status = 'published' or public.is_staff())
    )
  );

drop policy if exists "submissions_update_own_unapproved" on public.submissions;
create policy "submissions_update_own_unapproved"
  on public.submissions
  for update
  to authenticated
  using ((select auth.uid()) = user_id and status <> 'approved')
  with check ((select auth.uid()) = user_id and status <> 'approved');

drop trigger if exists submissions_set_updated_at on public.submissions;
create trigger submissions_set_updated_at
  before update on public.submissions
  for each row
  execute function public.set_updated_at();

-- Reset submission status to 'submitted' whenever a candidate edits after changes_requested
create or replace function public.reset_submission_status_on_edit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_staff() and old.status = 'changes_requested' then
    new.status := 'submitted';
    new.submitted_at := now();
  end if;
  return new;
end;
$$;

revoke all on function public.reset_submission_status_on_edit() from public, anon, authenticated;

drop trigger if exists submissions_reset_status_on_edit on public.submissions;
create trigger submissions_reset_status_on_edit
  before update on public.submissions
  for each row
  execute function public.reset_submission_status_on_edit();

-- 7. Reviews (mentor rubric & feedback)
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null unique references public.submissions(id) on delete cascade,
  reviewer_id uuid references public.profiles(id) on delete set null default auth.uid(),
  decision public.submission_status not null check (decision in ('in_review', 'approved', 'changes_requested')),
  score integer check (score is null or (score >= 0 and score <= 100)),
  rubric_notes jsonb not null default '[]'::jsonb,
  feedback_md text not null default '',
  reviewed_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists reviews_reviewer_idx on public.reviews (reviewer_id, reviewed_at desc);

alter table public.reviews enable row level security;

revoke all on table public.reviews from anon, authenticated;
grant select on table public.reviews to authenticated;

drop policy if exists "reviews_select_owner_or_staff" on public.reviews;
create policy "reviews_select_owner_or_staff"
  on public.reviews
  for select
  to authenticated
  using (
    public.is_staff()
    or exists (
      select 1 from public.submissions s
      where s.id = submission_id and s.user_id = (select auth.uid())
    )
  );

drop trigger if exists reviews_set_updated_at on public.reviews;
create trigger reviews_set_updated_at
  before update on public.reviews
  for each row
  execute function public.set_updated_at();

-- 8. Transactional Mentor Review RPC (updates submission status, saves rubric review, logs audit)
create or replace function public.review_submission(
  p_submission_id uuid,
  p_decision public.submission_status,
  p_score integer default null,
  p_rubric_notes jsonb default '[]'::jsonb,
  p_feedback_md text default ''
)
returns public.reviews
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reviewer uuid := auth.uid();
  v_sub public.submissions;
  v_review public.reviews;
begin
  if v_reviewer is null or not public.is_staff() then
    raise exception 'Mentor or admin role required to review submissions' using errcode = '42501';
  end if;

  if p_decision not in ('in_review', 'approved', 'changes_requested') then
    raise exception 'Invalid review decision: %', p_decision using errcode = '22023';
  end if;

  select * into v_sub
  from public.submissions
  where id = p_submission_id
  for update;

  if v_sub.id is null then
    raise exception 'Submission not found' using errcode = 'P0002';
  end if;

  update public.submissions
  set status = p_decision
  where id = p_submission_id;

  insert into public.reviews (
    submission_id, reviewer_id, decision, score, rubric_notes, feedback_md, reviewed_at
  )
  values (
    p_submission_id,
    v_reviewer,
    p_decision,
    p_score,
    coalesce(p_rubric_notes, '[]'::jsonb),
    coalesce(p_feedback_md, ''),
    now()
  )
  on conflict (submission_id) do update
    set
      reviewer_id = v_reviewer,
      decision = excluded.decision,
      score = excluded.score,
      rubric_notes = excluded.rubric_notes,
      feedback_md = excluded.feedback_md,
      reviewed_at = now()
  returning * into v_review;

  insert into public.audit_log (actor_id, action, entity_type, entity_id, metadata)
  values (
    v_reviewer,
    'submission.reviewed',
    'submission',
    p_submission_id::text,
    jsonb_build_object(
      'decision', p_decision,
      'score', p_score,
      'task_id', v_sub.task_id,
      'candidate_id', v_sub.user_id
    )
  );

  return v_review;
end;
$$;

revoke all on function public.review_submission(uuid, public.submission_status, integer, jsonb, text) from public, anon;
grant execute on function public.review_submission(uuid, public.submission_status, integer, jsonb, text) to authenticated;

-- 9. Audit trigger on workflows
create or replace function public.audit_workflow_changes()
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
    v_action := 'workflow.created';
    v_entity_id := new.id::text;
    v_meta := jsonb_build_object('slug', new.slug, 'title', new.title, 'status', new.status);
  elsif tg_op = 'UPDATE' then
    v_action := case
      when old.status <> new.status and new.status = 'published' then 'workflow.published'
      when old.status <> new.status and new.status = 'archived' then 'workflow.archived'
      else 'workflow.updated'
    end;
    v_entity_id := new.id::text;
    v_meta := jsonb_build_object('slug', new.slug, 'title', new.title, 'from_status', old.status, 'to_status', new.status);
  else
    v_action := 'workflow.deleted';
    v_entity_id := old.id::text;
    v_meta := jsonb_build_object('slug', old.slug, 'title', old.title);
  end if;

  insert into public.audit_log (actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), v_action, 'workflow', v_entity_id, v_meta);

  return coalesce(new, old);
end;
$$;

revoke all on function public.audit_workflow_changes() from public, anon, authenticated;

drop trigger if exists workflows_audit_trigger on public.workflows;
create trigger workflows_audit_trigger
  after insert or update or delete on public.workflows
  for each row
  execute function public.audit_workflow_changes();

-- 10. Private Storage Bucket for candidate task submissions (strict user folder isolation + staff read)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'submissions',
  'submissions',
  false,
  5242880,
  array[
    'image/webp',
    'image/png',
    'image/jpeg',
    'application/pdf',
    'text/plain',
    'text/markdown',
    'application/zip'
  ]
)
on conflict (id) do update
  set
    public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "submissions_storage_read_own_or_staff" on storage.objects;
create policy "submissions_storage_read_own_or_staff"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'submissions'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or public.is_staff()
    )
  );

drop policy if exists "submissions_storage_insert_own" on storage.objects;
create policy "submissions_storage_insert_own"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'submissions'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "submissions_storage_update_own" on storage.objects;
create policy "submissions_storage_update_own"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'submissions'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'submissions'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "submissions_storage_delete_own" on storage.objects;
create policy "submissions_storage_delete_own"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'submissions'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
