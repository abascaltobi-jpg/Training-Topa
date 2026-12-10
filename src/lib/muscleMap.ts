// Mapeo ejercicio → músculos acordado con el entrenador (el primero es el principal: suma 1 serie;
// los demás son secundarios: suman ½). Tiene prioridad sobre el catálogo general de ejercicios,
// que a veces pone como principal un músculo que no es (ej. glúteos en la sentadilla).
// Las claves son los nombres canónicos (los de Strava/catálogo); también se aceptan los nombres en castellano.
const M: [string[], string[]][] = [
  [["Bench Press", "Press de banca"], ["Chest", "Triceps", "Shoulders"]],
  [["Incline Barbell Bench Press", "Press inclinado con barra"], ["Chest", "Shoulders", "Triceps"]],
  [["Body Weight Dip", "Weighted Chest Dip", "Fondos", "Fondos con lastre"], ["Chest", "Triceps", "Shoulders"]],
  [["Butterfly Pec Deck", "Pec deck (mariposa)"], ["Chest"]],
  [["Pull Up", "Dominadas"], ["Lats", "Biceps"]],
  [["Row", "Machine Chest-Supported Row", "Machine Seated Row", "Seated Cable Row", "Remo", "Remo con apoyo de pecho", "Remo sentado en máquina"], ["Lats", "Biceps"]],
  [["Neutral-Grip Lat Pulldown", "Lat Pulldown", "Jalón agarre neutro", "Jalón al pecho"], ["Lats", "Biceps"]],
  [["Seated Dumbbell Shoulder Press", "Machine Seated Shoulder Press", "Press de hombros con mancuernas", "Press de hombros en máquina"], ["Shoulders", "Triceps"]],
  [["Lateral Raise", "Cable Lateral Raise", "Vuelos laterales"], ["Shoulders"]],
  [["Machine Rear Delt Reverse Fly", "Vuelos posteriores en máquina"], ["Shoulders", "Trapezius"]],
  [["Ez Bar Preacher Curl", "Dumbbell Hammer Curl", "Curl predicador con barra W", "Curl martillo"], ["Biceps"]],
  [["Cable Overhead Triceps Extension", "Cable Triceps Pushdown", "Extensión de tríceps sobre la cabeza en polea", "Extensión de tríceps en polea"], ["Triceps"]],
  [["Squat", "Barbell Squat", "Sentadilla", "Sentadilla con barra"], ["Quadriceps", "Glutes", "Hamstrings"]],
  [["Dumbbell Bulgarian Split Squats", "Sentadilla búlgara con mancuernas"], ["Quadriceps", "Glutes"]],
  [["Machine Hack Squat", "Machine Single Leg Quad Extension", "Sentadilla hack"], ["Quadriceps"]],
  [["Box Jump Over", "Salto al cajón"], ["Quadriceps", "Glutes"]],
  [["Romanian Deadlifts", "Barbell Romanian Deadlift", "Barbell Deadlift", "Peso muerto rumano", "Peso muerto con barra"], ["Hamstrings", "Glutes"]],
  [["Seated Machine Leg Curl"], ["Hamstrings"]],
  [["Machine Hip Adduction"], ["Adductors"]],
  [["Calf Raise", "Machine Calf Extension", "Elevación de gemelos"], ["Calves"]],
  [["Cable Crunch", "Hanging Leg Raise", "Pallof Press", "Chop", "Plank", "Dead Bug",
    "Crunch en polea", "Elevación de piernas colgado", "Press Pallof", "Plancha", "Bicho muerto"], ["Abdominals"]],
  [["Ab Wheel Rollout", "Rueda abdominal"], ["Abdominals", "Shoulders"]],
];
const MAP = new Map(M.flatMap(([names, muscles]) => names.map((n) => [n.toLowerCase(), muscles] as const)));

/** Músculos según el mapeo del entrenador (o null si el ejercicio no está en la lista). */
export function specMuscles(...names: (string | null | undefined)[]): string[] | null {
  for (const n of names) if (n) { const m = MAP.get(n.toLowerCase()); if (m) return m; }
  return null;
}

/** Nombres que usa el reloj Garmin y que equivalen a un ejercicio del catálogo.
 *  (Los que ya mapeaste a mano en Ajustes —jalón neutro, rueda, chop, fondos inclinados— no van acá:
 *  manda tu mapeo.) */
export const GARMIN_EXTRA_ALIAS: Record<string, string> = {
  NEUTRAL_GRIP_PULL_UP: "Neutral-Grip Lat Pulldown",
  NEUTRAL_GRIP_LAT_PULLDOWN: "Neutral-Grip Lat Pulldown", WEIGHTED_PULL_UP: "Pull Up",
  AB_WHEEL: "Ab Wheel Rollout", WEIGHTED_AB_WHEEL: "Ab Wheel Rollout",
  WEIGHTED_DIP: "Weighted Chest Dip", DIP: "Body Weight Dip",
  CABLE_CHOP: "Chop", WOODCHOP: "Chop", CABLE_WOODCHOP: "Chop",
  CABLE_CRUNCH: "Cable Crunch", KNEELING_CABLE_CRUNCH: "Cable Crunch", PALLOF_PRESS: "Pallof Press",
  DEAD_BUG: "Dead Bug", BUTTERFLY: "Butterfly Pec Deck", PEC_DECK: "Butterfly Pec Deck",
  MACHINE_HIP_ADDUCTION: "Machine Hip Adduction", HIP_ADDUCTION: "Machine Hip Adduction",
  SEATED_LEG_CURL: "Seated Machine Leg Curl", LEG_EXTENSIONS: "Machine Single Leg Quad Extension",
  BULGARIAN_SPLIT_SQUAT: "Dumbbell Bulgarian Split Squats", DUMBBELL_BULGARIAN_SPLIT_SQUAT: "Dumbbell Bulgarian Split Squats",
  HACK_SQUAT: "Machine Hack Squat", BOX_JUMP: "Box Jump Over",
  REAR_DELT_FLY: "Machine Rear Delt Reverse Fly", REVERSE_FLY: "Machine Rear Delt Reverse Fly",
  CHEST_SUPPORTED_ROW: "Machine Chest-Supported Row", MACHINE_ROW: "Machine Seated Row",
};

/** Nombre en castellano para ejercicios que no están en el catálogo general. */
export const EXTRA_ES: Record<string, string> = { Chop: "Chop en polea", "Dead Bug": "Bicho muerto", "Pallof Press": "Press Pallof" };
