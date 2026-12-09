-- Etapa 5: rutinas, semana tipo, fases de entrenamiento (periodización) y objetivos con fecha.

-- Fases del plan: progresión, semana fuerte, descarga, taper (afinar antes de una carrera), mantenimiento.
create table public.training_phases (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name       text not null,
  kind       text not null check (kind in ('progresion','fuerte','descarga','taper','mantenimiento')),
  start_date date not null,
  end_date   date not null check (end_date >= start_date),
  goal       text,
  notes      text,
  created_at timestamptz not null default now()
);

-- Rutinas (ej. "Upper A", "Lower").
create table public.routines (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name       text not null,
  notes      text,
  sort       smallint not null default 0,
  created_at timestamptz not null default now()
);

-- Ejercicios de cada rutina, con su esquema (series × repeticiones) y peso de referencia.
create table public.routine_exercises (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  routine_id       uuid not null references public.routines(id) on delete cascade,
  position         smallint not null default 0,
  exercise         text,                    -- nombre del catálogo (ej. "Bench Press"); null = libre
  label            text,                    -- nombre propio, si se quiere otro
  sets             smallint check (sets between 1 and 20),
  reps_min         smallint check (reps_min between 1 and 100),
  reps_max         smallint check (reps_max between 1 and 100),
  target_weight_kg numeric(6,2) check (target_weight_kg >= 0),
  notes            text
);
create index routine_exercises_routine on public.routine_exercises (routine_id, position);

-- Semana tipo. weekday: 0 = domingo … 6 = sábado.
create table public.week_plan (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  weekday    smallint not null check (weekday between 0 and 6),
  kind       text not null default 'descanso' check (kind in ('gym','cardio','descanso','otro')),
  routine_id uuid references public.routines(id) on delete set null,
  label      text,
  primary key (user_id, weekday)
);

-- Objetivos y competencias con fecha.
create table public.goals (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title      text not null,
  due_date   date,
  detail     text,
  done       boolean not null default false,
  created_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['training_phases','routines','routine_exercises','week_plan','goals'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format($p$create policy "propias_select" on public.%I for select to authenticated using ((select auth.uid()) = user_id)$p$, t);
    execute format($p$create policy "propias_insert" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)$p$, t);
    execute format($p$create policy "propias_update" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)$p$, t);
    execute format($p$create policy "propias_delete" on public.%I for delete to authenticated using ((select auth.uid()) = user_id)$p$, t);
  end loop;
end $$;

-- Qué rutina fue cada sesión de gimnasio (se puede elegir a mano desde la web).
alter table public.strength_sessions add column routine_id uuid references public.routines(id) on delete set null;
grant update (routine_id) on public.strength_sessions to authenticated;
create policy "propias_update" on public.strength_sessions for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
