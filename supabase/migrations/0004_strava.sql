-- Etapa 3: conexión con Strava.

-- Conexión de cada usuario con su cuenta de Strava (tokens OAuth).
create table public.strava_connections (
  user_id        uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  athlete_id     bigint not null,
  athlete_name   text,
  access_token   text not null,
  refresh_token  text not null,
  expires_at     timestamptz not null,
  scope          text,
  connected_at   timestamptz not null default now(),
  last_sync_at   timestamptz
);

-- Actividades importadas (de Strava por ahora; "source" deja lugar a otras fuentes, ej. Garmin).
create table public.activities (
  id                     bigint primary key,           -- id de la actividad en Strava
  user_id                uuid not null default auth.uid() references auth.users(id) on delete cascade,
  source                 text not null default 'strava',
  name                   text,
  sport_type             text,                         -- Run, TrailRun, Ride, Swim, WeightTraining, …
  workout_type           smallint,                     -- en carrera: 1 = competencia, 2 = fondo largo, 3 = entrenamiento
  start_date             timestamptz not null,
  start_date_local       timestamp not null,           -- hora local del lugar donde entrenaste
  distance_m             numeric(10,1),
  moving_time_s          integer,
  elapsed_time_s         integer,
  elevation_gain_m       numeric(7,1),
  average_speed_mps      numeric(6,3),
  max_speed_mps          numeric(6,3),
  average_heartrate      numeric(5,1),
  max_heartrate          numeric(5,1),
  average_cadence        numeric(5,1),
  average_watts          numeric(6,1),
  weighted_average_watts numeric(6,1),
  kilojoules             numeric(8,1),
  suffer_score           numeric(6,1),                 -- "Relative Effort" de Strava
  trainer                boolean,
  commute                boolean,
  gear_id                text,
  raw                    jsonb,                        -- respuesta completa de Strava, por si después necesitamos otro dato
  synced_at              timestamptz not null default now()
);
create index activities_user_date on public.activities (user_id, start_date desc);

do $$
declare t text;
begin
  foreach t in array array['strava_connections','activities'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format($p$create policy "propias_select" on public.%I for select to authenticated using ((select auth.uid()) = user_id)$p$, t);
    execute format($p$create policy "propias_insert" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)$p$, t);
    execute format($p$create policy "propias_update" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)$p$, t);
    execute format($p$create policy "propias_delete" on public.%I for delete to authenticated using ((select auth.uid()) = user_id)$p$, t);
  end loop;
end $$;
