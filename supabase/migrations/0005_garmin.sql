-- Etapa 4: datos de Garmin Connect (sincronizados por un programa que corre en GitHub Actions).

-- Métricas diarias de recuperación
create table public.garmin_daily (
  user_id              uuid not null references auth.users(id) on delete cascade,
  day                  date not null,
  sleep_seconds        integer,
  deep_sleep_seconds   integer,
  light_sleep_seconds  integer,
  rem_sleep_seconds    integer,
  awake_seconds        integer,
  sleep_score          smallint,
  hrv_last_night       smallint,     -- HRV promedio de la noche (ms)
  hrv_weekly_avg       smallint,
  hrv_status           text,         -- BALANCED, UNBALANCED, LOW, POOR
  hrv_baseline_low     smallint,
  hrv_baseline_high    smallint,
  resting_hr           smallint,
  body_battery_high    smallint,
  body_battery_low     smallint,
  body_battery_charged smallint,
  body_battery_drained smallint,
  stress_avg           smallint,
  steps                integer,
  raw                  jsonb,
  synced_at            timestamptz not null default now(),
  primary key (user_id, day)
);

-- Sesiones de fuerza (gimnasio) registradas con el reloj
create table public.strength_sessions (
  id                 bigint primary key,            -- id de la actividad en Garmin
  user_id            uuid not null references auth.users(id) on delete cascade,
  start_time         timestamptz not null,
  start_local        timestamp not null,
  name               text,
  duration_s         integer,
  avg_hr             smallint,
  max_hr             smallint,
  total_sets         smallint,
  total_reps         integer,
  total_volume_kg    numeric(9,1),                  -- suma de kilos × repeticiones
  strava_activity_id bigint,                        -- la misma sesión en Strava, si existe
  raw                jsonb,
  synced_at          timestamptz not null default now()
);
create index strength_sessions_user_date on public.strength_sessions (user_id, start_time desc);

-- Cada serie de cada sesión
create table public.strength_sets (
  session_id        bigint not null references public.strength_sessions(id) on delete cascade,
  set_index         smallint not null,
  user_id           uuid not null references auth.users(id) on delete cascade,
  exercise_category text,          -- ej. BENCH_PRESS
  exercise_name     text,          -- ej. BARBELL_BENCH_PRESS
  set_type          text,          -- ACTIVE (serie) o REST (descanso)
  reps              smallint,
  weight_kg         numeric(6,2),
  duration_s        numeric(7,1),
  start_time        timestamptz,
  primary key (session_id, set_index)
);
create index strength_sets_user_exercise on public.strength_sets (user_id, exercise_category);

-- Registro de cada sincronización (para saber si anduvo)
create table public.garmin_sync_log (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  ok          boolean,
  message     text
);

-- Llave de sesión de Garmin: SOLO la lee el programa de sincronización (clave secreta).
-- RLS activado y sin reglas = nadie con sesión normal la puede leer, ni siquiera vos desde la app.
create table public.garmin_tokens (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  tokens     text not null,
  updated_at timestamptz not null default now()
);
alter table public.garmin_tokens enable row level security;
revoke all on public.garmin_tokens from anon, authenticated;

-- Las demás: cada usuario solo LEE lo suyo (las escribe el programa de sincronización).
do $$
declare t text;
begin
  foreach t in array array['garmin_daily','strength_sessions','strength_sets','garmin_sync_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format($p$create policy "propias_select" on public.%I for select to authenticated using ((select auth.uid()) = user_id)$p$, t);
  end loop;
end $$;
