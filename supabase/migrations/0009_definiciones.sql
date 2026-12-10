-- Etapa de "definiciones": mapeo de ejercicios de Garmin, objetivo nutricional por tipo de día,
-- hora del pesaje, comidas estimadas y gasto calórico de Garmin.

-- 1) Ejercicios que Garmin nombra distinto: o son iguales a uno del catálogo, o se les asignan músculos a mano.
create table public.exercise_mappings (
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  source_name   text not null,            -- nombre tal como llega (ej. "Weighted Base Rotations")
  catalog_name  text,                     -- si es igual a un ejercicio del catálogo
  name_es       text,                     -- si no: nombre en castellano
  muscle_groups text[],                   -- y músculos (el primero es el principal)
  created_at    timestamptz not null default now(),
  primary key (user_id, source_name),
  check (catalog_name is not null or (muscle_groups is not null and array_length(muscle_groups, 1) > 0))
);

-- 2) Objetivo nutricional por tipo de día (entreno / descanso). Proteína y grasa fijas, los carbos completan.
create table public.nutrition_plan (
  user_id            uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  kcal_train         integer not null default 1850 check (kcal_train between 800 and 6000),
  kcal_rest          integer not null default 1650 check (kcal_rest between 800 and 6000),
  protein_g_per_kg   numeric(3,2) not null default 1.9 check (protein_g_per_kg between 0.8 and 3.5),
  fat_g              integer not null default 55 check (fat_g between 20 and 250),
  fat_min_g_per_kg   numeric(3,2) not null default 0.8 check (fat_min_g_per_kg between 0.3 and 2),
  updated_at         timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['exercise_mappings', 'nutrition_plan'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format($p$create policy "propias_select" on public.%I for select to authenticated using ((select auth.uid()) = user_id)$p$, t);
    execute format($p$create policy "propias_insert" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)$p$, t);
    execute format($p$create policy "propias_update" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)$p$, t);
    execute format($p$create policy "propias_delete" on public.%I for delete to authenticated using ((select auth.uid()) = user_id)$p$, t);
  end loop;
end $$;

-- 3) Hora del pesaje: el valor del día es el primero de la mañana.
alter table public.weigh_ins add column measured_at time;

-- 4) Comidas estimadas (ej. cargadas por Claude a ojo) vs medidas.
alter table public.meals add column estimated boolean not null default false;

-- 5) Gasto calórico del día según Garmin (metabolismo basal + actividad).
alter table public.garmin_daily add column kcal_total integer, add column kcal_active integer, add column kcal_bmr integer;
update public.garmin_daily set
  kcal_total = nullif(raw->'stats'->>'totalKilocalories', '')::numeric::integer,
  kcal_active = nullif(raw->'stats'->>'activeKilocalories', '')::numeric::integer;
