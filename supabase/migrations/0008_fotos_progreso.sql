-- Fotos de progreso: la imagen va a Storage (bucket privado "progreso", una carpeta por usuario)
-- y acá queda la fecha, la pose y la ruta del archivo.
create table public.progress_photos (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  taken_on    date not null,
  pose        text not null check (pose in ('frente', 'perfil', 'espalda')),
  path        text not null unique,
  notes       text,
  created_at  timestamptz not null default now()
);
create index progress_photos_user_date on public.progress_photos (user_id, taken_on);
alter table public.progress_photos enable row level security;
grant select, insert, delete on public.progress_photos to authenticated;
create policy "propias_select" on public.progress_photos for select to authenticated using ((select auth.uid()) = user_id);
create policy "propias_insert" on public.progress_photos for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "propias_delete" on public.progress_photos for delete to authenticated using ((select auth.uid()) = user_id);

-- Bucket privado: solo imágenes, hasta 5 MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('progreso', 'progreso', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Cada usuario solo puede leer, subir y borrar dentro de su carpeta (<su id>/...).
create policy "progreso_propias_select" on storage.objects for select to authenticated
  using (bucket_id = 'progreso' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "progreso_propias_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'progreso' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "progreso_propias_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'progreso' and (storage.foldername(name))[1] = (select auth.uid())::text);
