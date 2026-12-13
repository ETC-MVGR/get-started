-- Explicit Phase 2 RLS & mentor review tests (rolled back cleanly)
begin;

insert into auth.users (id, email, raw_user_meta_data, aud, role)
values
  ('11111111-1111-1111-1111-111111111111', 'p2_cand1@etc.local', '{"name":"Cand One"}', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 'p2_cand2@etc.local', '{"name":"Cand Two"}', 'authenticated', 'authenticated'),
  ('44444444-4444-4444-4444-444444444444', 'p2_mentor@etc.local', '{"name":"Mentor One"}', 'authenticated', 'authenticated');

update public.profiles set role = 'mentor' where id = '44444444-4444-4444-4444-444444444444';

do $$
declare
  v_wf_pub uuid := 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1';
  v_wf_draft uuid := 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2';
  v_step1 uuid := 'cccccccc-cccc-cccc-cccc-ccccccccccc1';
  v_task1 uuid := 'dddddddd-dddd-dddd-dddd-ddddddddddd1';
  v_sub1 uuid;
  v_cnt int;
  v_rev public.reviews;
  v_status public.submission_status;
begin
  -- Mentor authors published & draft workflows + step + task
  perform set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated"}', true);
  set local role authenticated;

  insert into public.workflows (id, slug, title, summary, status, published_at)
  values
    (v_wf_pub, 'p2-rag-catchup', 'RAG Catch-Up Guide', 'Learn retrieval.', 'published', now()),
    (v_wf_draft, 'p2-hidden-draft', 'Draft Guide', 'Secret.', 'draft', null);

  insert into public.steps (id, workflow_id, position, title, body_md)
  values (v_step1, v_wf_pub, 1, 'Clone Starter', 'Run `git clone`');

  insert into public.tasks (id, workflow_id, title, task_type, rubric_md)
  values (v_task1, v_wf_pub, 'Submit Repo Link', 'code', 'Include README and tests');

  -- Anon checks
  reset role;
  perform set_config('request.jwt.claims', '{}', true);
  set local role anon;

  select count(*) into v_cnt from public.workflows where id in (v_wf_pub, v_wf_draft);
  if v_cnt <> 1 then
    raise exception 'Anon should only see 1 published workflow, saw %', v_cnt;
  end if;

  begin
    perform count(*) from public.submissions;
    raise exception 'Anon select on submissions should fail';
  exception when insufficient_privilege then null;
  end;

  -- Candidate 1 tracks progress + submits work
  reset role;
  perform set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
  set local role authenticated;

  begin
    insert into public.workflows (slug, title) values ('cand-wf', 'Illegal');
    raise exception 'Candidate workflow insert should fail';
  exception when insufficient_privilege then null;
  end;

  insert into public.progress (step_id) values (v_step1);

  insert into public.submissions (task_id, content_url, content_text)
  values (v_task1, 'https://github.com/example/rag', 'Done')
  returning id into v_sub1;

  -- Candidate cannot self-approve submission status directly
  begin
    update public.submissions set status = 'approved' where id = v_sub1;
    raise exception 'Candidate direct status update must fail';
  exception when insufficient_privilege then null;
  end;

  -- Candidate 2 isolation check
  perform set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
  select count(*) into v_cnt from public.submissions where id = v_sub1;
  if v_cnt <> 0 then
    raise exception 'Candidate 2 saw Candidate 1 submission';
  end if;

  -- Candidate 2 cannot invoke review_submission
  begin
    perform public.review_submission(v_sub1, 'approved', 100, '[]'::jsonb, 'Nice');
    raise exception 'Candidate should not be able to review';
  exception when insufficient_privilege then null;
  end;

  -- Mentor reviews and approves Candidate 1 submission
  perform set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated"}', true);
  select * into v_rev from public.review_submission(v_sub1, 'approved', 94, '["Clean README"]'::jsonb, 'Great setup!');
  if v_rev.score <> 94 or v_rev.decision <> 'approved' then
    raise exception 'Unexpected review payload';
  end if;

  -- Candidate 1 sees feedback + submission is now approved
  perform set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
  select status into v_status from public.submissions where id = v_sub1;
  select count(*) into v_cnt from public.reviews where submission_id = v_sub1;
  if v_status <> 'approved' or v_cnt <> 1 then
    raise exception 'Candidate 1 review visibility failed (status=%, rev=%)', v_status, v_cnt;
  end if;

  reset role;
end $$;

select 'PHASE2_RLS_AND_REVIEW_PASSED' as result;
rollback;
