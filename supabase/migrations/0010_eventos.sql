-- Eventos puntuales del calendario (carrera, fútbol, etc.), además de la semana tipo.
-- Pueden repetirse todas las semanas y pueden reemplazar lo planificado ese día.
create table public.calendar_events (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  event_date    date not null,
  title         text not null check (char_length(title) between 1 and 120),
  kind          text not null default 'otro' check (kind in ('carrera', 'deporte', 'gym', 'cardio', 'descanso', 'otro')),
  start_time    time,
  repeat_weekly boolean not null default false,
  repeat_until  date,
  skip_dates    date[] not null default '{}',
  replaces_plan boolean not null default true,
  routine_id    uuid references public.routines(id) on delete set null,
  notes         text check (char_length(notes) <= 500),
  created_at    timestamptz not null default now(),
  check (repeat_until is null or repeat_until >= event_date)
);
create index calendar_events_user_date on public.calendar_events (user_id, event_date);

alter table public.calendar_events enable row level security;
grant select, insert, update, delete on public.calendar_events to authenticated;
create policy "propias_select" on public.calendar_events for select to authenticated using ((select auth.uid()) = user_id);
create policy "propias_insert" on public.calendar_events for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "propias_update" on public.calendar_events for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "propias_delete" on public.calendar_events for delete to authenticated using ((select auth.uid()) = user_id);
