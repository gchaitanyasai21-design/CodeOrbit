-- ============================================================================
-- CodeOrbit — fix module column check + RLS delete policies
-- Run after 0004_teams_modules.sql. Idempotent: safe to run more than once.
-- ============================================================================
--
-- 1. Drop the old fixed-list CHECK on team_members.module (if 0004 missed it)
--    so custom module keys can be stored.
-- 2. Add missing DELETE policies for submissions and ai_reports so task delete,
--    module force-remove and team delete cascades succeed instead of failing on
--    foreign keys, leaving orphan rows.

-- (1) Drop any leftover fixed-list check on team_members.module.
do $$
declare
  c record;
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.team_members'::regclass
      and contype = 'c'
      and (
        pg_get_constraintdef(oid) ilike '%uiux%'
        or pg_get_constraintdef(oid) ilike '%prototype%'
        or pg_get_constraintdef(oid) ilike '%database%uiux%'
      )
  loop
    execute format('alter table public.team_members drop constraint %I', c.conname);
  end loop;
end;
$$;

-- (2) Missing DELETE policies.

alter table public.submissions enable row level security;
alter table public.ai_reports enable row level security;

drop policy if exists "submissions_delete_lead_or_author" on public.submissions;
create policy "submissions_delete_lead_or_author"
  on public.submissions for delete
  to authenticated
  using (public.is_team_lead(team_id) or author_id = auth.uid());

drop policy if exists "ai_reports_delete_team" on public.ai_reports;
create policy "ai_reports_delete_team"
  on public.ai_reports for delete
  to authenticated
  using (public.is_submission_team_member(submission_id));

-- activity_events had no DELETE policy, which blocked team-delete cascades.
drop policy if exists "activity_events_delete_team" on public.activity_events;
create policy "activity_events_delete_team"
  on public.activity_events for delete
  to authenticated
  using (public.is_team_member(team_id));

grant delete on public.submissions to authenticated;
grant delete on public.ai_reports to authenticated;
grant delete on public.activity_events to authenticated;