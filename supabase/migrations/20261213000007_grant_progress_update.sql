-- PostgREST .upsert() uses INSERT ... ON CONFLICT DO UPDATE, which requires UPDATE grant + RLS policy.
grant update on table public.progress to authenticated;

drop policy if exists "progress_update_own" on public.progress;
create policy "progress_update_own"
  on public.progress
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
