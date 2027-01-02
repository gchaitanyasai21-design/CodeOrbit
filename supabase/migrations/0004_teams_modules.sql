-- ============================================================================
-- CodeOrbit — custom modules per team, up to 7 members, many teams per user
-- Run after 0003_integration.sql. Idempotent: safe to run more than once.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Custom modules stored per team. `team_members.module` and `tasks.module`
-- store the module `key` (a slug such as "frontend").
-- ----------------------------------------------------------------------------
create table if not exists public.team_modules (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  key text not null,
  name text not null,
  color text not null default '#a78bfa',
  created_at timestamptz not null default now(),
  unique (team_id, key)
);

create unique index if not exists team_modules_team_name_lower_idx
  on public.team_modules (team_id, lower(name));
create index if not exists team_modules_team_id_idx on public.team_modules (team_id);

-- Module names are free text now: drop the old fixed-list check on team_members.
do $$
declare
  c record;
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.team_members'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%database%'
  loop
    execute format('alter table public.team_members drop constraint %I', c.conname);
  end loop;
end;
$$;

-- Seed the four classic modules for teams that have none yet.
insert into public.team_modules (team_id, key, name, color)
select t.id, d.key, d.name, d.color
from public.teams t
cross join (
  values
    ('database', 'Database', '#22d3ee'),
    ('uiux', 'UI/UX', '#a78bfa'),
    ('api', 'API', '#fbbf24'),
    ('prototype', 'Prototype', '#34d399')
) as d(key, name, color)
where not exists (select 1 from public.team_modules m where m.team_id = t.id)
on conflict do nothing;

-- ----------------------------------------------------------------------------
-- RPC: create_team — many teams per user, seed the four default modules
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

  insert into public.team_modules (team_id, key, name, color)
  values
    (v_team.id, 'database', 'Database', '#22d3ee'),
    (v_team.id, 'uiux', 'UI/UX', '#a78bfa'),
    (v_team.id, 'api', 'API', '#fbbf24'),
    (v_team.id, 'prototype', 'Prototype', '#34d399');

  return to_jsonb(v_team);
end;
$$;

-- ----------------------------------------------------------------------------
-- RPC: join_team_by_code — max 7 members, module must exist in team_modules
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

  select count(*) into v_count from public.team_members where team_id = v_team_id;
  if v_count >= 7 then
    raise exception 'team_full';
  end if;

  v_module := nullif(trim(coalesce(p_module, '')), '');
  if v_module is not null and not exists (
    select 1 from public.team_modules
    where team_id = v_team_id and key = v_module
  ) then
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
-- Row Level Security for team_modules
-- ----------------------------------------------------------------------------
alter table public.team_modules enable row level security;

drop policy if exists "team_modules_select_team" on public.team_modules;
create policy "team_modules_select_team"
  on public.team_modules for select
  to authenticated
  using (public.is_team_member(team_id));

drop policy if exists "team_modules_insert_lead" on public.team_modules;
create policy "team_modules_insert_lead"
  on public.team_modules for insert
  to authenticated
  with check (public.is_team_lead(team_id));

drop policy if exists "team_modules_update_lead" on public.team_modules;
create policy "team_modules_update_lead"
  on public.team_modules for update
  to authenticated
  using (public.is_team_lead(team_id))
  with check (public.is_team_lead(team_id));

drop policy if exists "team_modules_delete_lead" on public.team_modules;
create policy "team_modules_delete_lead"
  on public.team_modules for delete
  to authenticated
  using (public.is_team_lead(team_id));

grant select, insert, update, delete on public.team_modules to authenticated;
revoke all on public.team_modules from anon;

-- ----------------------------------------------------------------------------
-- Team delete (lead) and leave (self) policies
-- ----------------------------------------------------------------------------
drop policy if exists "teams_delete_lead" on public.teams;
create policy "teams_delete_lead"
  on public.teams for delete
  to authenticated
  using (public.is_team_lead(id));

drop policy if exists "team_members_delete_self" on public.team_members;
create policy "team_members_delete_self"
  on public.team_members for delete
  to authenticated
  using (user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- Realtime: stream module changes so open canvases refresh
-- ----------------------------------------------------------------------------
alter table public.team_modules replica identity full;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.team_modules;
    exception when duplicate_object then null;
    end;
  end if;
end;
$$;
