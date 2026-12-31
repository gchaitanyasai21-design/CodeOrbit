-- ============================================================================
-- CodeOrbit — Phase 1 schema (Supabase / Postgres)
-- Run this file in the Supabase SQL Editor or with `supabase db push`.
-- It is idempotent: safe to run more than once.
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- updated_at helper
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- Tables
-- ----------------------------------------------------------------------------

create table if not exists public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  github_username text,
  avatar_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  repo_owner text,
  repo_name text,
  invite_code text not null unique
    default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.team_members (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  role text not null default 'member' check (role in ('lead', 'member')),
  module text check (module in ('database', 'uiux', 'api', 'prototype')),
  branch_name text,
  created_at timestamptz not null default now(),
  unique (team_id, user_id),
  unique (team_id, module)
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  module text not null,
  title text not null,
  description text,
  status text not null default 'todo'
    check (status in ('todo', 'in_progress', 'submitted', 'approved', 'changes_requested')),
  assigned_to uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  team_id uuid not null references public.teams (id) on delete cascade,
  author_id uuid not null references public.users (id) on delete cascade,
  branch_name text,
  pr_number integer,
  pr_url text,
  status text not null default 'pending'
    check (status in ('pending', 'ai_checking', 'ai_passed', 'ai_flagged', 'approved', 'merged', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ai_reports (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions (id) on delete cascade,
  verdict text not null check (verdict in ('pass', 'warning', 'fail')),
  summary text,
  issues jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  constraint ai_reports_issues_is_array check (jsonb_typeof(issues) = 'array')
);

create table if not exists public.activity_events (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  user_id uuid references public.users (id) on delete set null,
  type text not null check (type in ('online', 'offline', 'working', 'submitted', 'approved', 'merged', 'rejected', 'comment')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- Indexes
-- ----------------------------------------------------------------------------
create index if not exists team_members_team_id_idx on public.team_members (team_id);
create index if not exists team_members_user_id_idx on public.team_members (user_id);
create index if not exists tasks_team_module_idx on public.tasks (team_id, module);
create index if not exists tasks_assigned_to_idx on public.tasks (assigned_to);
create index if not exists submissions_team_status_idx on public.submissions (team_id, status);
create index if not exists submissions_task_id_idx on public.submissions (task_id);
create index if not exists submissions_author_id_idx on public.submissions (author_id);
create index if not exists ai_reports_submission_id_idx on public.ai_reports (submission_id);
create index if not exists activity_events_team_created_idx
  on public.activity_events (team_id, created_at desc);

-- ----------------------------------------------------------------------------
-- updated_at triggers
-- ----------------------------------------------------------------------------
drop trigger if exists tasks_set_updated_at on public.tasks;
create trigger tasks_set_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

drop trigger if exists submissions_set_updated_at on public.submissions;
create trigger submissions_set_updated_at
  before update on public.submissions
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Auto-create a public.users row for every new auth.users row
-- ----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (id, github_username, avatar_url)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data ->> 'user_name',
      new.raw_user_meta_data ->> 'preferred_username',
      new.raw_user_meta_data ->> 'login',
      split_part(coalesce(new.email, ''), '@', 1)
    ),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do update
    set github_username = coalesce(excluded.github_username, public.users.github_username),
        avatar_url = coalesce(excluded.avatar_url, public.users.avatar_url);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- RLS helper functions (SECURITY DEFINER avoids recursive RLS checks)
-- ----------------------------------------------------------------------------
create or replace function public.is_team_member(p_team_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.team_members tm
    where tm.team_id = p_team_id
      and tm.user_id = auth.uid()
  );
$$;

create or replace function public.is_team_lead(p_team_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.team_members tm
    where tm.team_id = p_team_id
      and tm.user_id = auth.uid()
      and tm.role = 'lead'
  );
$$;

create or replace function public.is_team_creator(p_team_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.teams t
    where t.id = p_team_id
      and t.created_by = auth.uid()
  );
$$;

create or replace function public.shares_team_with(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.team_members mine
    join public.team_members theirs on theirs.team_id = mine.team_id
    where mine.user_id = auth.uid()
      and theirs.user_id = p_user_id
  );
$$;

create or replace function public.is_submission_team_member(p_submission_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.submissions s
    where s.id = p_submission_id
      and public.is_team_member(s.team_id)
  );
$$;

-- ----------------------------------------------------------------------------
-- RPC: create_team (atomic: team + lead membership)
-- ----------------------------------------------------------------------------
create or replace function public.create_team(
  p_name text,
  p_repo_owner text,
  p_repo_name text,
  p_invite_code text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_team public.teams;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;

  if p_name is null or char_length(trim(p_name)) < 2 or char_length(trim(p_name)) > 60 then
    raise exception 'invalid_team_name';
  end if;

  if exists (select 1 from public.team_members where user_id = auth.uid()) then
    raise exception 'already_in_team';
  end if;

  insert into public.teams (name, repo_owner, repo_name, invite_code, created_by)
  values (
    trim(p_name),
    nullif(trim(coalesce(p_repo_owner, '')), ''),
    nullif(trim(coalesce(p_repo_name, '')), ''),
    coalesce(
      upper(nullif(trim(coalesce(p_invite_code, '')), '')),
      upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))
    ),
    auth.uid()
  )
  returning * into v_team;

  insert into public.team_members (team_id, user_id, role)
  values (v_team.id, auth.uid(), 'lead');

  return to_jsonb(v_team);
end;
$$;

-- ----------------------------------------------------------------------------
-- RPC: join_team_by_code (invite code join, max 4 members, one module each)
-- ----------------------------------------------------------------------------
create or replace function public.join_team_by_code(
  p_invite_code text,
  p_module text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_team_id uuid;
  v_count integer;
  v_module text;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;

  select id into v_team_id
  from public.teams
  where invite_code = upper(trim(coalesce(p_invite_code, '')));

  if v_team_id is null then
    raise exception 'invalid_invite_code';
  end if;

  if exists (
    select 1 from public.team_members
    where team_id = v_team_id and user_id = auth.uid()
  ) then
    return v_team_id;
  end if;

  if exists (select 1 from public.team_members where user_id = auth.uid()) then
    raise exception 'already_in_team';
  end if;

  select count(*) into v_count from public.team_members where team_id = v_team_id;
  if v_count >= 4 then
    raise exception 'team_full';
  end if;

  v_module := nullif(trim(coalesce(p_module, '')), '');
  if v_module is not null and v_module not in ('database', 'uiux', 'api', 'prototype') then
    raise exception 'invalid_module';
  end if;

  if v_module is not null and exists (
    select 1 from public.team_members
    where team_id = v_team_id and module = v_module
  ) then
    raise exception 'module_taken';
  end if;

  insert into public.team_members (team_id, user_id, role, module, branch_name)
  values (
    v_team_id,
    auth.uid(),
    'member',
    v_module,
    case when v_module is null then null else 'feature/' || v_module end
  );

  return v_team_id;
end;
$$;

-- ----------------------------------------------------------------------------
-- Row Level Security
-- ----------------------------------------------------------------------------
alter table public.users enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.tasks enable row level security;
alter table public.submissions enable row level security;
alter table public.ai_reports enable row level security;
alter table public.activity_events enable row level security;

-- users ----------------------------------------------------------------------
drop policy if exists "users_select_self_or_teammates" on public.users;
create policy "users_select_self_or_teammates"
  on public.users for select
  to authenticated
  using (id = auth.uid() or public.shares_team_with(id));

drop policy if exists "users_insert_self" on public.users;
create policy "users_insert_self"
  on public.users for insert
  to authenticated
  with check (id = auth.uid());

drop policy if exists "users_update_self" on public.users;
create policy "users_update_self"
  on public.users for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- teams ----------------------------------------------------------------------
drop policy if exists "teams_select_member" on public.teams;
create policy "teams_select_member"
  on public.teams for select
  to authenticated
  using (public.is_team_member(id));

drop policy if exists "teams_insert_creator" on public.teams;
create policy "teams_insert_creator"
  on public.teams for insert
  to authenticated
  with check (created_by = auth.uid());

drop policy if exists "teams_update_lead" on public.teams;
create policy "teams_update_lead"
  on public.teams for update
  to authenticated
  using (public.is_team_lead(id) or created_by = auth.uid())
  with check (public.is_team_lead(id) or created_by = auth.uid());

-- team_members ---------------------------------------------------------------
drop policy if exists "team_members_select_team" on public.team_members;
create policy "team_members_select_team"
  on public.team_members for select
  to authenticated
  using (user_id = auth.uid() or public.is_team_member(team_id));

drop policy if exists "team_members_insert_lead_or_creator" on public.team_members;
create policy "team_members_insert_lead_or_creator"
  on public.team_members for insert
  to authenticated
  with check (
    public.is_team_lead(team_id)
    or (user_id = auth.uid() and role = 'lead' and public.is_team_creator(team_id))
  );

drop policy if exists "team_members_update_lead" on public.team_members;
create policy "team_members_update_lead"
  on public.team_members for update
  to authenticated
  using (public.is_team_lead(team_id))
  with check (public.is_team_lead(team_id));

drop policy if exists "team_members_delete_lead" on public.team_members;
create policy "team_members_delete_lead"
  on public.team_members for delete
  to authenticated
  using (public.is_team_lead(team_id));

-- tasks ----------------------------------------------------------------------
drop policy if exists "tasks_select_team" on public.tasks;
create policy "tasks_select_team"
  on public.tasks for select
  to authenticated
  using (public.is_team_member(team_id));

drop policy if exists "tasks_insert_lead" on public.tasks;
create policy "tasks_insert_lead"
  on public.tasks for insert
  to authenticated
  with check (public.is_team_lead(team_id));

drop policy if exists "tasks_update_lead_or_assignee" on public.tasks;
create policy "tasks_update_lead_or_assignee"
  on public.tasks for update
  to authenticated
  using (public.is_team_lead(team_id) or assigned_to = auth.uid())
  with check (public.is_team_lead(team_id) or assigned_to = auth.uid());

drop policy if exists "tasks_delete_lead" on public.tasks;
create policy "tasks_delete_lead"
  on public.tasks for delete
  to authenticated
  using (public.is_team_lead(team_id));

-- submissions ----------------------------------------------------------------
drop policy if exists "submissions_select_team" on public.submissions;
create policy "submissions_select_team"
  on public.submissions for select
  to authenticated
  using (public.is_team_member(team_id));

drop policy if exists "submissions_insert_author" on public.submissions;
create policy "submissions_insert_author"
  on public.submissions for insert
  to authenticated
  with check (author_id = auth.uid() and public.is_team_member(team_id));

drop policy if exists "submissions_update_lead_or_author" on public.submissions;
create policy "submissions_update_lead_or_author"
  on public.submissions for update
  to authenticated
  using (public.is_team_lead(team_id) or author_id = auth.uid())
  with check (public.is_team_lead(team_id) or author_id = auth.uid());

-- ai_reports -----------------------------------------------------------------
drop policy if exists "ai_reports_select_team" on public.ai_reports;
create policy "ai_reports_select_team"
  on public.ai_reports for select
  to authenticated
  using (public.is_submission_team_member(submission_id));

drop policy if exists "ai_reports_insert_team" on public.ai_reports;
create policy "ai_reports_insert_team"
  on public.ai_reports for insert
  to authenticated
  with check (public.is_submission_team_member(submission_id));

drop policy if exists "ai_reports_update_team" on public.ai_reports;
create policy "ai_reports_update_team"
  on public.ai_reports for update
  to authenticated
  using (public.is_submission_team_member(submission_id))
  with check (public.is_submission_team_member(submission_id));

-- activity_events ------------------------------------------------------------
drop policy if exists "activity_select_team" on public.activity_events;
create policy "activity_select_team"
  on public.activity_events for select
  to authenticated
  using (public.is_team_member(team_id));

drop policy if exists "activity_insert_self" on public.activity_events;
create policy "activity_insert_self"
  on public.activity_events for insert
  to authenticated
  with check (public.is_team_member(team_id) and user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- Grants (RLS still applies; anon gets nothing)
-- ----------------------------------------------------------------------------
grant usage on schema public to authenticated;
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;

grant execute on function public.create_team(text, text, text, text) to authenticated;
grant execute on function public.join_team_by_code(text, text) to authenticated;
grant execute on function public.is_team_member(uuid) to authenticated;
grant execute on function public.is_team_lead(uuid) to authenticated;
grant execute on function public.is_team_creator(uuid) to authenticated;
grant execute on function public.shares_team_with(uuid) to authenticated;
grant execute on function public.is_submission_team_member(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- Realtime: broadcast changes on team-scoped tables (Phase 3 uses these)
-- ----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.activity_events;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.tasks;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.submissions;
    exception when duplicate_object then null;
    end;
  end if;
end;
$$;
