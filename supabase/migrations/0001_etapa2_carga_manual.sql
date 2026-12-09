-- Etapa 2: carga manual de pesajes, antropometría y comidas.
-- Cada tabla guarda el usuario dueño de la fila (user_id) y tiene RLS:
-- cada persona solo puede ver, cargar, editar y borrar SUS propias filas.

-- ───────────── Pesajes (balanza de casa) ─────────────
create table public.weigh_ins (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  measured_on    date not null default current_date,
  weight_kg      numeric(5,2) not null check (weight_kg > 20 and weight_kg < 300),
  body_fat_pct   numeric(4,1) check (body_fat_pct between 2 and 70),
  muscle_mass_kg numeric(5,2) check (muscle_mass_kg > 0),
  water_pct      numeric(4,1) check (water_pct between 20 and 80),
  notes          text,
  created_at     timestamptz not null default now()
);
create index weigh_ins_user_date on public.weigh_ins (user_id, measured_on desc);

-- ───────────── Estudios antropométricos ─────────────
-- Pliegues en mm, perímetros en cm. Pensado para informes tipo ISAK.
create table public.anthropometry (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users(id) on delete cascade,
  measured_on        date not null default current_date,
  evaluator          text,
  weight_kg          numeric(5,2),
  height_cm          numeric(5,1),
  -- Pliegues cutáneos (mm)
  sf_triceps         numeric(4,1),
  sf_subscapular     numeric(4,1),
  sf_biceps          numeric(4,1),
  sf_iliac_crest     numeric(4,1),
  sf_supraspinale    numeric(4,1),
  sf_abdominal       numeric(4,1),
  sf_thigh           numeric(4,1),
  sf_calf            numeric(4,1),
  -- Suma de 6 pliegues (ISAK): tríceps, subescapular, supraespinal, abdominal, muslo y pantorrilla
  sum_6_skinfolds    numeric(5,1) generated always as
                       (sf_triceps + sf_subscapular + sf_supraspinale + sf_abdominal + sf_thigh + sf_calf) stored,
  -- Perímetros (cm)
  g_arm_relaxed      numeric(4,1),
  g_arm_flexed       numeric(4,1),
  g_waist            numeric(5,1),
  g_hip              numeric(5,1),
  g_thigh            numeric(4,1),
  g_calf             numeric(4,1),
  -- Resultados del informe
  body_fat_pct       numeric(4,1),
  muscle_mass_kg     numeric(5,2),
  adipose_mass_kg    numeric(5,2),
  bone_mass_kg       numeric(5,2),
  notes              text,
  created_at         timestamptz not null default now()
);
create index anthropometry_user_date on public.anthropometry (user_id, measured_on desc);

-- ───────────── Comidas ─────────────
create table public.meals (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  eaten_on    date not null default current_date,
  meal_type   text not null check (meal_type in
                ('desayuno','almuerzo','merienda','cena','colacion','pre_entreno','post_entreno')),
  description text not null,
  kcal        numeric(6,0) check (kcal >= 0),
  protein_g   numeric(5,1) check (protein_g >= 0),
  carbs_g     numeric(5,1) check (carbs_g >= 0),
  fat_g       numeric(5,1) check (fat_g >= 0),
  notes       text,
  created_at  timestamptz not null default now()
);
create index meals_user_date on public.meals (user_id, eaten_on desc);

-- ───────────── Seguridad (RLS): cada uno ve solo lo suyo ─────────────
do $$
declare t text;
begin
  foreach t in array array['weigh_ins','anthropometry','meals'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format($p$create policy "propias_select" on public.%I for select to authenticated using ((select auth.uid()) = user_id)$p$, t);
    execute format($p$create policy "propias_insert" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)$p$, t);
    execute format($p$create policy "propias_update" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)$p$, t);
    execute format($p$create policy "propias_delete" on public.%I for delete to authenticated using ((select auth.uid()) = user_id)$p$, t);
  end loop;
end $$;
