-- Reacomodar la semana: lo que toca un día puntual, cuando lo moviste desde otro día.
-- Manda sobre la semana tipo y sobre los eventos. moved_from = de qué día vino (para mostrarlo).
create table public.plan_overrides (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day        date not null,
  kind       text not null check (kind in ('gym', 'cardio', 'descanso', 'otro')),
  routine_id uuid references public.routines(id) on delete set null,
  label      text check (char_length(label) <= 120),
  moved_from date,
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.plan_overrides enable row level security;
grant select, insert, update, delete on public.plan_overrides to authenticated;
create policy "propias_select" on public.plan_overrides for select to authenticated using ((select auth.uid()) = user_id);
create policy "propias_insert" on public.plan_overrides for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "propias_update" on public.plan_overrides for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "propias_delete" on public.plan_overrides for delete to authenticated using ((select auth.uid()) = user_id);
