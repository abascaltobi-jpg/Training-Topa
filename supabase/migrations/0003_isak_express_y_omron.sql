-- 1) Pesajes: las métricas de la balanza Omron.
--    Peso, % grasa, % músculo esquelético y nivel de grasa visceral (escala 1–30).
alter table public.weigh_ins drop column muscle_mass_kg;
alter table public.weigh_ins drop column water_pct;
alter table public.weigh_ins add column muscle_pct numeric(4,1) check (muscle_pct between 5 and 70);
alter table public.weigh_ins add column visceral_fat numeric(3,1) check (visceral_fat between 1 and 30);

-- 2) Antropometría: mismo formato que el informe ISAKMetry "Express" (perfil restringido ISAK).
--    Los índices (IMC, cintura/cadera, perímetros corregidos, % de cada masa, etc.) se calculan
--    en la app a partir de estas medidas, así no hay que cargarlos a mano.
drop table public.anthropometry;
create table public.anthropometry (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users(id) on delete cascade,
  measured_on        date not null default current_date,
  evaluator          text,
  -- Medidas básicas
  weight_kg          numeric(5,2),
  height_cm          numeric(5,1),
  -- Pliegues (mm)
  sf_triceps         numeric(4,1),
  sf_subscapular     numeric(4,1),
  sf_supraspinale    numeric(4,1),
  sf_abdominal       numeric(4,1),
  sf_thigh           numeric(4,1),
  sf_calf            numeric(4,1),
  sum_6_skinfolds    numeric(5,1) generated always as
                       (sf_triceps + sf_subscapular + sf_supraspinale + sf_abdominal + sf_thigh + sf_calf) stored,
  -- Perímetros (cm)
  g_arm_relaxed      numeric(4,1),
  g_arm_flexed       numeric(4,1),
  g_waist            numeric(5,1),
  g_hip              numeric(5,1),
  g_thigh            numeric(4,1),
  g_calf             numeric(4,1),
  -- Composición corporal (resultados del informe)
  fat_mass_kg        numeric(5,2),  -- Masa grasa (Faulkner, 1966)
  fat_free_mass_kg   numeric(5,2),  -- Masa libre de grasa
  adipose_tissue_kg  numeric(5,2),  -- Tejido adiposo (Kerr, 1991)
  muscle_tissue_kg   numeric(5,2),  -- Tejido muscular (Lee, 2000)
  notes              text,
  created_at         timestamptz not null default now()
);
create index anthropometry_user_date on public.anthropometry (user_id, measured_on desc);
alter table public.anthropometry enable row level security;
revoke all on public.anthropometry from anon;
grant select, insert, update, delete on public.anthropometry to authenticated;
create policy "propias_select" on public.anthropometry for select to authenticated using ((select auth.uid()) = user_id);
create policy "propias_insert" on public.anthropometry for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "propias_update" on public.anthropometry for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "propias_delete" on public.anthropometry for delete to authenticated using ((select auth.uid()) = user_id);
