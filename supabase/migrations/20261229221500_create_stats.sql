create table public.stats (
  user_id uuid primary key references auth.users (id) on delete cascade,
  games integer not null default 0,
  wins integer not null default 0,
  best integer,
  updated_at timestamptz not null default now()
);
alter table public.stats enable row level security;
revoke all on public.stats from anon, authenticated;
grant select on public.stats to authenticated;
grant select, insert, update, delete on public.stats to service_role;
create policy "Eigene Statistik lesen" on public.stats for select to authenticated using ((select auth.uid()) = user_id);

create or replace function public.record_result(p_user uuid, p_score integer, p_won boolean) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.stats as s (user_id, games, wins, best) values (p_user, 1, p_won::int, p_score)
  on conflict (user_id) do update set games = s.games + 1, wins = s.wins + excluded.wins,
    best = greatest(s.best, excluded.best), updated_at = now();
exception when foreign_key_violation then null; -- Konto wurde inzwischen gelöscht
end $$;
revoke all on function public.record_result(uuid, integer, boolean) from public, anon, authenticated;
grant execute on function public.record_result(uuid, integer, boolean) to service_role;
