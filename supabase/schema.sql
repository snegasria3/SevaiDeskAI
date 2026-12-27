-- Operator accounts. Run once in the Supabase SQL editor. Safe to run again.
-- Holds operators only. Customer papers and cases never come here.

create table if not exists public.accounts (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '' check (char_length(name) <= 60),
  centre text not null default '' check (char_length(centre) <= 80),
  -- Opens the encrypted cases on the operator's computer. Useless without that computer.
  vault_key text not null
    default encode(extensions.gen_random_bytes(32), 'base64'),
  created_at timestamptz not null default now()
);

-- Nobody reads the table directly, not even a signed-in user. The two functions below are the
-- only way in, and each works on the caller's own row.
alter table public.accounts enable row level security;
revoke all on public.accounts from public, anon, authenticated;

create or replace function public.open_account()
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  found public.accounts;
begin
  if me is null then
    raise exception 'not signed in';
  end if;
  insert into public.accounts (id, name, centre)
  select
    u.id,
    left(coalesce(
      nullif(trim(u.raw_user_meta_data ->> 'name'), ''),
      nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''),
      split_part(u.email, '@', 1)
    ), 60),
    left(coalesce(trim(u.raw_user_meta_data ->> 'centre'), ''), 80)
  from auth.users u
  where u.id = me
  on conflict (id) do nothing;
  select * into strict found from public.accounts a where a.id = me;
  return json_build_object(
    'id', found.id, 'name', found.name, 'centre', found.centre, 'vault_key', found.vault_key
  );
end
$$;

create or replace function public.delete_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  delete from auth.users where id = auth.uid();
end
$$;

revoke execute on function public.open_account(), public.delete_account() from public, anon;
grant execute on function public.open_account(), public.delete_account() to authenticated;
