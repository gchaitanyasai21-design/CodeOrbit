-- ============================================================================
-- CodeOrbit — Phase 5–7 schema additions
-- Run after 0001_init.sql. Idempotent: safe to run more than once.
-- ============================================================================

-- Submission payloads: files sent to GitHub, commit message, PR diff for review.
alter table public.submissions add column if not exists commit_message text;
alter table public.submissions add column if not exists files jsonb not null default '[]'::jsonb;
alter table public.submissions add column if not exists diff text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'submissions_files_is_array'
      and conrelid = 'public.submissions'::regclass
  ) then
    alter table public.submissions
      add constraint submissions_files_is_array check (jsonb_typeof(files) = 'array');
  end if;
end;
$$;

-- Latest AI report lookup.
create index if not exists ai_reports_submission_created_idx
  on public.ai_reports (submission_id, created_at desc);

-- Realtime: full row data for filtered UPDATE/DELETE events.
alter table public.tasks replica identity full;
alter table public.submissions replica identity full;
alter table public.activity_events replica identity full;

-- Realtime: stream AI reports so open review modals refresh.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.ai_reports;
    exception when duplicate_object then null;
    end;
  end if;
end;
$$;
