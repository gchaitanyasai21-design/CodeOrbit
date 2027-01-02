-- ============================================================================
-- CodeOrbit — lock down function execute grants
-- Run after 0007_encrypt_github_tokens.sql. Idempotent: safe to run more than once.
-- ============================================================================
--
-- Supabase grants EXECUTE on new public functions to anon and authenticated by
-- default. Revoking from PUBLIC alone does not remove the anon grant. The
-- functions below check auth.uid(), so anon calls fail or return null. This
-- migration removes the anon grant too (least privilege).

revoke all on function public.save_github_token(text) from public, anon;
revoke all on function public.get_github_token() from public, anon;
revoke all on function public.clear_github_token() from public, anon;
revoke all on function public.github_token_key() from public, anon;

revoke all on function public.create_team(text, text, text, text) from public, anon;
revoke all on function public.join_team_by_code(text, text) from public, anon;

revoke all on function public.is_team_member(uuid) from public, anon;
revoke all on function public.is_team_lead(uuid) from public, anon;
revoke all on function public.is_team_creator(uuid) from public, anon;
revoke all on function public.shares_team_with(uuid) from public, anon;
revoke all on function public.is_submission_team_member(uuid) from public, anon;

-- Trigger functions are called by triggers only, not by client roles.
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;

-- Signed-in users keep the RPC and RLS helper grants.
grant execute on function public.save_github_token(text) to authenticated;
grant execute on function public.get_github_token() to authenticated;
grant execute on function public.clear_github_token() to authenticated;
grant execute on function public.create_team(text, text, text, text) to authenticated;
grant execute on function public.join_team_by_code(text, text) to authenticated;
grant execute on function public.is_team_member(uuid) to authenticated;
grant execute on function public.is_team_lead(uuid) to authenticated;
grant execute on function public.is_team_creator(uuid) to authenticated;
grant execute on function public.shares_team_with(uuid) to authenticated;
grant execute on function public.is_submission_team_member(uuid) to authenticated;
