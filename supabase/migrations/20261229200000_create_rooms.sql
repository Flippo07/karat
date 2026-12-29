create table public.rooms (
  code text primary key check (code ~ '^[A-Z2-9]{5}$'),
  state jsonb not null,
  tokens jsonb not null,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index rooms_updated_at_idx on public.rooms (updated_at);
create index rooms_created_at_idx on public.rooms (created_at);
alter table public.rooms enable row level security;
revoke all on public.rooms from anon, authenticated;
grant select, insert, update, delete on public.rooms to service_role;
comment on table public.rooms is 'Spielräume. Zugriff nur über die Edge Function karat, daher bewusst keine RLS-Policies.';
