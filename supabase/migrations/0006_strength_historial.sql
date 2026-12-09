-- De dónde salen las series de cada sesión: 'garmin' (automático) o 'strava' (corregidas a mano en Strava).
-- La sincronización con Garmin NO pisa las series de una sesión marcada 'strava'.
alter table public.strength_sessions add column sets_source text not null default 'garmin'
  check (sets_source in ('garmin', 'strava'));

-- Catálogo de ejercicios: nombre, nombre en castellano y grupos musculares que trabaja.
create table public.exercise_catalog (
  name          text primary key,        -- como lo nombra Strava/Garmin, ej. "Bench Press"
  name_es       text,
  muscle_groups text[] not null default '{}'
);
alter table public.exercise_catalog enable row level security;
revoke all on public.exercise_catalog from anon;
grant select on public.exercise_catalog to authenticated;
create policy "lectura" on public.exercise_catalog for select to authenticated using (true);
