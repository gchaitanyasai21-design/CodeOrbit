-- ============================================================================
-- CodeOrbit — encrypt saved GitHub tokens at rest
-- Run after 0006_github_tokens.sql. Idempotent: safe to run more than once.
-- ============================================================================
--
-- 1. A private app_secrets table holds one random key. Clients have no access.
-- 2. save_github_token encrypts the token with pgcrypto (PGP symmetric, ASCII armor).
-- 3. get_github_token decrypts it for the signed-in user.
-- 4. Existing plain-text rows are encrypted in place.

create extension if not exists pgcrypto;

create table if not exists public.app_secrets (
  name text primary key,
  secret text not null
);

alter table public.app_secrets enable row level security;
revoke all on table public.app_secrets from anon, authenticated;

-- Session search path so gen_random_bytes resolves on Supabase (extensions schema)
-- and on local Postgres (public schema).
set search_path = public, extensions;

insert into public.app_secrets (name, secret)
values ('github_token_key', encode(gen_random_bytes(32), 'hex'))
on conflict (name) do nothing;

create or replace function public.github_token_key()
returns text
language sql
stable
security definer
set search_path = public, extensions
as $$
  select secret from public.app_secrets where name = 'github_token_key';
$$;

revoke all on function public.github_token_key() from public;
revoke all on function public.github_token_key() from anon, authenticated;

create or replace function public.save_github_token(p_token text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_key text;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;

  if p_token is null or char_length(trim(p_token)) < 10 then
    raise exception 'invalid_token';
  end if;

  v_key := public.github_token_key();
  if v_key is null then
    raise exception 'encryption_key_missing';
  end if;

  insert into public.github_tokens (user_id, access_token, updated_at)
  values (auth.uid(), armor(pgp_sym_encrypt(trim(p_token), v_key)), now())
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
set search_path = public, extensions
as $$
  select case
    when t.access_token like '-----BEGIN PGP MESSAGE-----%'
      then pgp_sym_decrypt(dearmor(t.access_token), public.github_token_key())
    else t.access_token
  end
  from public.github_tokens t
  where t.user_id = auth.uid();
$$;

create or replace function public.clear_github_token()
returns void
language plpgsql
security definer
set search_path = public, extensions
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

-- Encrypt any rows that still hold a plain token. Skip rows already encrypted.
do $$
declare
  v_key text;
begin
  v_key := public.github_token_key();
  if v_key is not null then
    update public.github_tokens
    set access_token = armor(pgp_sym_encrypt(access_token, v_key)),
        updated_at = now()
    where access_token not like '-----BEGIN PGP MESSAGE-----%';
  end if;
end;
$$;
