export type ActionResult = { ok?: boolean; error?: string; message?: string; garmin?: boolean } | null;

export const MEAL_TYPES = [
  { value: "desayuno", label: "Desayuno" },
  { value: "colacion", label: "Colación" },
  { value: "almuerzo", label: "Almuerzo" },
  { value: "pre_entreno", label: "Pre entreno" },
  { value: "post_entreno", label: "Post entreno" },
  { value: "merienda", label: "Merienda" },
  { value: "cena", label: "Cena" },
] as const;

/** Días de la semana, en el orden que se muestran (lunes primero). weekday: 0 = domingo. */
export const WEEKDAYS = [
  { weekday: 1, label: "Lunes" }, { weekday: 2, label: "Martes" }, { weekday: 3, label: "Miércoles" },
  { weekday: 4, label: "Jueves" }, { weekday: 5, label: "Viernes" }, { weekday: 6, label: "Sábado" },
  { weekday: 0, label: "Domingo" },
] as const;

export type NutritionTarget = {
  weekday: number; day_label: string | null;
  kcal: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null;
};
