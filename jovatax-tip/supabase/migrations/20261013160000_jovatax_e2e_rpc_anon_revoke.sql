-- Hardening: revoke EXECUTE on Jovatax SECURITY DEFINER RPCs from anon/public.
-- Functions already raise not_authenticated / forbidden, but anon should not call them.
-- Authenticated retain EXECUTE (app + RLS still apply).

revoke all on function public.jovatax_consume_ai_exchange(text, text) from public, anon;
grant execute on function public.jovatax_consume_ai_exchange(text, text) to authenticated;

revoke all on function public.jovatax_ai_quota_status(uuid) from public, anon;
grant execute on function public.jovatax_ai_quota_status(uuid) to authenticated;

revoke all on function public.jovatax_can_use_feature(text, uuid) from public, anon;
grant execute on function public.jovatax_can_use_feature(text, uuid) to authenticated;

revoke all on function public.jovatax_create_delegation(jsonb) from public, anon;
grant execute on function public.jovatax_create_delegation(jsonb) to authenticated;

revoke all on function public.jovatax_revoke_delegation(uuid, text) from public, anon;
grant execute on function public.jovatax_revoke_delegation(uuid, text) to authenticated;

revoke all on function public.jovatax_active_delegation(uuid) from public, anon;
grant execute on function public.jovatax_active_delegation(uuid) to authenticated;

revoke all on function public.jovatax_log_delegation_action(uuid, text, jsonb, jsonb, text, text) from public, anon;
grant execute on function public.jovatax_log_delegation_action(uuid, text, jsonb, jsonb, text, text) to authenticated;

revoke all on function public.jovatax_record_payment_reminder(text, text, boolean) from public, anon;
grant execute on function public.jovatax_record_payment_reminder(text, text, boolean) to authenticated;

revoke all on function public.jovatax_effective_plan(uuid) from public, anon;
grant execute on function public.jovatax_effective_plan(uuid) to authenticated;

revoke all on function public.jovatax_can_use_premium_assistant(uuid) from public, anon;
grant execute on function public.jovatax_can_use_premium_assistant(uuid) to authenticated;
