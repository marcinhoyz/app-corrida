-- Esquema inicial do app de corrida.
-- Cada usuário só enxerga e altera as próprias atividades (Row Level Security).

create table public.activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  distance_m double precision not null check (distance_m >= 0),
  duration_s double precision not null check (duration_s >= 0),
  avg_pace_s_per_km double precision,
  elevation_gain_m double precision not null default 0,
  -- Melhores esforços dentro da corrida, usados para os recordes pessoais.
  best_1k_s double precision,
  best_5k_s double precision,
  best_10k_s double precision,
  -- Trajeto: lista de [longitude, latitude, altitude|null, timestamp_ms].
  route jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index activities_user_started_idx on public.activities (user_id, started_at desc);

create table public.activity_splits (
  activity_id uuid not null references public.activities (id) on delete cascade,
  km integer not null check (km > 0),
  distance_m double precision not null,
  duration_s double precision not null,
  pace_s_per_km double precision not null,
  elevation_gain_m double precision not null default 0,
  primary key (activity_id, km)
);

alter table public.activities enable row level security;
alter table public.activity_splits enable row level security;

create policy "atividades: dono lê" on public.activities
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "atividades: dono cria" on public.activities
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "atividades: dono altera" on public.activities
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "atividades: dono apaga" on public.activities
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "parciais: dono lê" on public.activity_splits
  for select to authenticated using (
    exists (select 1 from public.activities a where a.id = activity_id and a.user_id = (select auth.uid()))
  );
create policy "parciais: dono cria" on public.activity_splits
  for insert to authenticated with check (
    exists (select 1 from public.activities a where a.id = activity_id and a.user_id = (select auth.uid()))
  );
create policy "parciais: dono apaga" on public.activity_splits
  for delete to authenticated using (
    exists (select 1 from public.activities a where a.id = activity_id and a.user_id = (select auth.uid()))
  );

-- Recordes pessoais por usuário (respeita o RLS de quem consulta).
create view public.personal_records with (security_invoker = true) as
select
  user_id,
  min(best_1k_s) as best_1k_s,
  min(best_5k_s) as best_5k_s,
  min(best_10k_s) as best_10k_s
from public.activities
group by user_id;

-- Totais por mês (fuso de São Paulo), base da comparação mês a mês.
create view public.monthly_stats with (security_invoker = true) as
select
  user_id,
  to_char(started_at at time zone 'America/Sao_Paulo', 'YYYY-MM') as month,
  count(*) as runs,
  sum(distance_m) as distance_m,
  sum(duration_s) as duration_s,
  case when sum(distance_m) > 0 then sum(duration_s) / (sum(distance_m) / 1000) end as avg_pace_s_per_km,
  sum(elevation_gain_m) as elevation_gain_m
from public.activities
group by user_id, month;
