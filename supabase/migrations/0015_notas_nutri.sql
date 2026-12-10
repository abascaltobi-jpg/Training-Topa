-- Notas para la nutricionista (salen en el informe imprimible).
alter table public.nutrition_plan add column if not exists share_notes text check (char_length(share_notes) <= 2000);
