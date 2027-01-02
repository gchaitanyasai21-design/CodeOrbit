-- ============================================================================
-- CodeOrbit — per-user GitHub tokens
-- Run after 0005_delete_policies.sql. Idempotent: safe to run more than once.
-- ============================================================================
--
-- Each signed-in user gets their own GitHub OAuth token from Supabase Auth at
-- login. All GitHub calls (repo list, push, PR, merge, checks) use that token.
-- The table is private: it has no client policies. Only the SECURITY DEFINER
-- functions below read or write the row for auth.uid().

create table if not exists public.github_tokens (
  user_id uuid primary key references public.users (id) on delete cascade,
  access_token text not null,
  updated_at timestamptz not null default now()
);

alter table public.github_tokens enable row level security;
revoke all on table public.github_tokens from anon, authenticated;

create or replace function public.save_github_token(p_token text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;

  if p_token is null or char_length(trim(p_token)) < 10 then
    raise exception 'invalid_token';
  end if;

  insert into public.github_tokens (user_id, access_token, updated_at)
  values (auth.uid(), trim(p_token), now())
  on conflict (user_id) do update
    set access_token = excluded.access_token,
        updated_at = now();
end;
$$;

create or replace function public.get_github_token()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select access_token
  from public.github_tokens
  where user_id = auth.uid();
$$;

create or replace function public.clear_github_token()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return;
  end if;

  delete from public.github_tokens where user_id = auth.uid();
end;
$$;

revoke all on function public.save_github_token(text) from public;
revoke all on function public.get_github_token() from public;
revoke all on function public.clear_github_token() from public;

grant execute on function public.save_github_token(text) to authenticated;
grant execute on function public.get_github_token() to authenticated;
grant execute on function public.clear_github_token() to authenticated;
