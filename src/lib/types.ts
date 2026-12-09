export type ActionResult = { ok?: boolean; error?: string } | null;

export const MEAL_TYPES = [
  { value: "desayuno", label: "Desayuno" },
  { value: "colacion", label: "Colación" },
  { value: "almuerzo", label: "Almuerzo" },
  { value: "pre_entreno", label: "Pre entreno" },
  { value: "post_entreno", label: "Post entreno" },
  { value: "merienda", label: "Merienda" },
  { value: "cena", label: "Cena" },
] as const;
