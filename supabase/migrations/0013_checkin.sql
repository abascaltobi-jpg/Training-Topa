-- Check-in subjetivo del día (1 a 5): esfuerzo percibido del entrenamiento (RPE), hambre, ánimo y energía.
create table public.daily_checkins (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day        date not null,
  rpe        smallint check (rpe between 1 and 5),
  hunger     smallint check (hunger between 1 and 5),
  mood       smallint check (mood between 1 and 5),
  energy     smallint check (energy between 1 and 5),
  notes      text check (char_length(notes) <= 500),
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.daily_checkins enable row level security;
grant select, insert, update, delete on public.daily_checkins to authenticated;
create policy "propias_select" on public.daily_checkins for select to authenticated using ((select auth.uid()) = user_id);
create policy "propias_insert" on public.daily_checkins for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "propias_update" on public.daily_checkins for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "propias_delete" on public.daily_checkins for delete to authenticated using ((select auth.uid()) = user_id);
