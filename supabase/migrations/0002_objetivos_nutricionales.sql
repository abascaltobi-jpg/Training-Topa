-- Objetivos de alimentación según el día de la semana (no es lo mismo un lunes que un jueves).
-- weekday: 0 = domingo, 1 = lunes, … 6 = sábado.
create table public.nutrition_targets (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  weekday    smallint not null check (weekday between 0 and 6),
  day_label  text,
  kcal       numeric(6,0) check (kcal >= 0),
  protein_g  numeric(5,1) check (protein_g >= 0),
  carbs_g    numeric(5,1) check (carbs_g >= 0),
  fat_g      numeric(5,1) check (fat_g >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, weekday)
);

alter table public.nutrition_targets enable row level security;
revoke all on public.nutrition_targets from anon;
grant select, insert, update, delete on public.nutrition_targets to authenticated;
create policy "propias_select" on public.nutrition_targets for select to authenticated using ((select auth.uid()) = user_id);
create policy "propias_insert" on public.nutrition_targets for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "propias_update" on public.nutrition_targets for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "propias_delete" on public.nutrition_targets for delete to authenticated using ((select auth.uid()) = user_id);
