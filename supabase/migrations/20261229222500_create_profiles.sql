create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  username text not null check (username ~ '^[A-Za-z0-9ÄÖÜäöüß._-]{3,14}$'),
  username_key text generated always as (lower(username)) stored unique,
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.profiles to service_role;
create policy "Eigenes Profil lesen" on public.profiles for select to authenticated using ((select auth.uid()) = user_id);
