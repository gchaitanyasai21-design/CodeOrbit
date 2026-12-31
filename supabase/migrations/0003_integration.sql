-- ============================================================================
-- CodeOrbit — Phase 9: AI integration runs
-- Run after 0002_workflow.sql. Idempotent: safe to run more than once.
-- ============================================================================

create table if not exists public.integration_runs (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions (id) on delete cascade,
  status text not null default 'running'
    check (status in ('running', 'completed', 'needs_human_decision', 'failed', 'approved', 'rejected')),
  base_branch text,
  branch_name text,
  pr_number integer,
  pr_url text,
  summary text,
  decision_reason text,
  issues jsonb not null default '[]'::jsonb,
  files jsonb not null default '[]'::jsonb,
  check_status text not null default 'pending'
    check (check_status in ('pending', 'running', 'passed', 'failed', 'not_configured')),
  checks jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'integration_runs_issues_is_array'
      and conrelid = 'public.integration_runs'::regclass
  ) then
    alter table public.integration_runs
      add constraint integration_runs_issues_is_array check (jsonb_typeof(issues) = 'array');
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'integration_runs_files_is_array'
      and conrelid = 'public.integration_runs'::regclass
  ) then
    alter table public.integration_runs
      add constraint integration_runs_files_is_array check (jsonb_typeof(files) = 'array');
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'integration_runs_checks_is_array'
      and conrelid = 'public.integration_runs'::regclass
  ) then
    alter table public.integration_runs
      add constraint integration_runs_checks_is_array check (jsonb_typeof(checks) = 'array');
  end if;
end;
$$;

create index if not exists integration_runs_submission_created_idx
  on public.integration_runs (submission_id, created_at desc);

drop trigger if exists integration_runs_set_updated_at on public.integration_runs;
create trigger integration_runs_set_updated_at
  before update on public.integration_runs
  for each row execute function public.set_updated_at();

alter table public.integration_runs enable row level security;

drop policy if exists "integration_runs_select_team" on public.integration_runs;
create policy "integration_runs_select_team"
  on public.integration_runs for select
  to authenticated
  using (public.is_submission_team_member(submission_id));

drop policy if exists "integration_runs_insert_team" on public.integration_runs;
create policy "integration_runs_insert_team"
  on public.integration_runs for insert
  to authenticated
  with check (public.is_submission_team_member(submission_id));

drop policy if exists "integration_runs_update_team" on public.integration_runs;
create policy "integration_runs_update_team"
  on public.integration_runs for update
  to authenticated
  using (public.is_submission_team_member(submission_id))
  with check (public.is_submission_team_member(submission_id));

drop policy if exists "integration_runs_delete_team" on public.integration_runs;
create policy "integration_runs_delete_team"
  on public.integration_runs for delete
  to authenticated
  using (public.is_submission_team_member(submission_id));

grant select, insert, update, delete on public.integration_runs to authenticated;
revoke all on public.integration_runs from anon;

alter table public.integration_runs replica identity full;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.integration_runs;
    exception when duplicate_object then null;
    end;
  end if;
end;
$$;
