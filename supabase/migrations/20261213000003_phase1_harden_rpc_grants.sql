-- Tighten execute privileges on trigger and auth-only RPCs so anon cannot invoke them
revoke all on function public.audit_event_changes() from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.current_app_role() from public, anon;
revoke all on function public.register_for_event(uuid, text) from public, anon;
revoke all on function public.cancel_registration(uuid) from public, anon;

grant execute on function public.current_app_role() to authenticated;
grant execute on function public.register_for_event(uuid, text) to authenticated;
grant execute on function public.cancel_registration(uuid) to authenticated;
