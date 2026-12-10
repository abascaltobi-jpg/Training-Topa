-- Peso meta (opcional): se dibuja como línea punteada en la tendencia de peso.
alter table public.nutrition_plan add column if not exists target_weight_kg numeric(4,1) check (target_weight_kg between 30 and 250);
