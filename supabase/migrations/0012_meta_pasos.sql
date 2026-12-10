-- Meta de pasos diaria que tiene configurada el reloj (Garmin la ajusta sola si está en automático).
alter table public.garmin_daily add column if not exists steps_goal integer;
