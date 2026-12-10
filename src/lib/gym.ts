// Gimnasio: une los nombres de Garmin y Strava, calcula músculos trabajados, 1RM estimado y récords.
import type { SupabaseClient } from "@supabase/supabase-js";
import { toNum } from "./format";
import { EXTRA_ES, GARMIN_EXTRA_ALIAS, specMuscles } from "./muscleMap";

export const UNKNOWN = "Unknown";

/** Garmin nombra los ejercicios en MAYÚSCULAS_CON_GUIONES. Los llevamos al nombre de Strava/catálogo
 *  para que un mismo ejercicio no aparezca dos veces (ej. "BENCH_PRESS" y "Bench Press"). */
const GARMIN_ALIAS: Record<string, string> = {
  UNKNOWN: UNKNOWN,
  BENCH_PRESS: "Bench Press", BARBELL_BENCH_PRESS: "Bench Press",
  INCLINE_BARBELL_BENCH_PRESS: "Incline Barbell Bench Press",
  CURL: "Curl", DUMBBELL_HAMMER_CURL: "Dumbbell Hammer Curl", HAMMER_CURL: "Dumbbell Hammer Curl",
  CABLE_HAMMER_CURL: "Cable Biceps Curl", CABLE_BICEPS_CURL: "Cable Biceps Curl",
  EZ_BAR_PREACHER_CURL: "Ez Bar Preacher Curl",
  ROW: "Row", INDOOR_ROW: "Rowing Machine", SEATED_CABLE_ROW: "Seated Cable Row",
  PULL_UP: "Pull Up", LAT_PULLDOWN: "Lat Pulldown",
  SQUAT: "Squat", WEIGHTED_SQUAT: "Squat", BARBELL_BACK_SQUAT: "Barbell Squat", BARBELL_SQUAT: "Barbell Squat",
  DEADLIFT: "Barbell Deadlift", BARBELL_DEADLIFT: "Barbell Deadlift", ROMANIAN_DEADLIFT: "Romanian Deadlifts",
  SIT_UP: "Sit Up", WEIGHTED_SIT_UP: "Sit Up", GET_UP_SIT_UP: "Sit Up",
  TRICEPS_EXTENSION: "Triceps Extension", CABLE_OVERHEAD_TRICEPS_EXTENSION: "Cable Overhead Triceps Extension",
  TRICEPS_PRESSDOWN: "Cable Triceps Pushdown", BODY_WEIGHT_DIP: "Body Weight Dip", DUMBBELL_KICKBACK: "Dumbbell Kickback",
  LATERAL_RAISE: "Lateral Raise", ONE_ARM_CABLE_LATERAL_RAISE: "Cable Lateral Raise", CABLE_LATERAL_RAISE: "Cable Lateral Raise",
  SHOULDER_PRESS: "Machine Seated Shoulder Press", SEATED_DUMBBELL_SHOULDER_PRESS: "Seated Dumbbell Shoulder Press",
  HANGING_LEG_RAISE: "Hanging Leg Raise", HANGING_KNEE_RAISE: "Hanging Knee Raise",
  WEIGHTED_STANDING_CALF_RAISE: "Calf Raise", STANDING_CALF_RAISE: "Calf Raise",
  WEIGHTED_LEG_CURL: "Seated Machine Leg Curl", LEG_CURL: "Seated Machine Leg Curl",
  PLANK: "Plank", SIDE_PLANK: "Side Plank", RUSSIAN_TWIST: "Russian Twist",
};

export const MUSCLE_ES: Record<string, string> = {
  Chest: "Pecho", Lats: "Dorsales", Trapezius: "Trapecio", Shoulders: "Hombros", Biceps: "Bíceps",
  Triceps: "Tríceps", Forearms: "Antebrazos", Abdominals: "Abdominales", "Lower Back": "Lumbares",
  Glutes: "Glúteos", Quadriceps: "Cuádriceps", Hamstrings: "Isquiotibiales", Adductors: "Aductores",
  Abductors: "Abductores", Calves: "Gemelos",
};
/** Orden fijo para mostrar los grupos musculares (de arriba hacia abajo del cuerpo). */
export const MUSCLE_ORDER = Object.keys(MUSCLE_ES);

export type CatalogRow = { name: string; name_es: string | null; muscle_groups: string[] };
/** Ejercicio que vos mapeaste a mano: o es igual a uno del catálogo, o tiene sus propios músculos. */
export type MappingRow = { source_name: string; catalog_name: string | null; name_es: string | null; muscle_groups: string[] | null };

export type GymSet = {
  index: number; exercise: string; category: string | null;
  reps: number | null; weight: number | null; duration: number | null;
  /** Serie de calentamiento: menos del 60 % del peso de la serie más pesada de ese ejercicio ese día. No suma volumen. */
  warmup?: boolean;
};
export type GymSession = {
  id: number; date: string; time: string; name: string; durationS: number | null;
  avgHr: number | null; source: "garmin" | "strava"; stravaId: number | null;
  /** Nombres revisados por vos (en Strava, o en Garmin después de la importación). Solo estas cuentan para récords. */
  reviewed: boolean;
  totalSets: number; totalReps: number; volume: number; sets: GymSet[];
  /** Rutina elegida a mano para esta sesión (si no, se adivina por los ejercicios). */
  routineId: string | null;
};

/** Nombre "canónico" del ejercicio (el de Strava/catálogo). */
export function canonical(name: string | null, category?: string | null): string {
  if (!name) return UNKNOWN;
  if (GARMIN_ALIAS[name]) return GARMIN_ALIAS[name];
  if (GARMIN_EXTRA_ALIAS[name]) return GARMIN_EXTRA_ALIAS[name];
  if (/^[A-Z0-9_]+$/.test(name)) {
    // Nombre de Garmin sin equivalencia: lo pasamos a "Title Case" para que se lea.
    return name.toLowerCase().split("_").map((w) => w[0]?.toUpperCase() + w.slice(1)).join(" ") || (category ?? UNKNOWN);
  }
  return name;
}

export class Catalog {
  private map: Map<string, CatalogRow>;
  constructor(rows: CatalogRow[], mappings: MappingRow[] = []) {
    this.map = new Map(rows.map((r) => [r.name, r]));
    // Los ejercicios mapeados a mano con músculos propios se suman como si fueran del catálogo
    for (const m of mappings) {
      if (!m.catalog_name && m.muscle_groups?.length && !this.map.has(m.source_name)) {
        this.map.set(m.source_name, { name: m.source_name, name_es: m.name_es, muscle_groups: m.muscle_groups });
      }
    }
  }
  /** Todos los ejercicios del catálogo, ordenados por nombre en castellano. */
  options() {
    return [...this.map.values()].filter((r) => r.name !== UNKNOWN)
      .map((r) => ({ value: r.name, label: r.name_es ?? r.name }))
      .sort((a, b) => a.label.localeCompare(b.label, "es"));
  }
  label(name: string) {
    if (name === UNKNOWN) return "Sin identificar";
    return this.map.get(name)?.name_es ?? EXTRA_ES[name] ?? name;
  }
  /** Ejercicios de abdominales: se siguen por repeticiones, el 1RM no tiene sentido. */
  repsOnly(name: string) {
    return this.muscles(name)[0] === "Abdominals";
  }
  /** Músculos del ejercicio (el primero es el principal). Si el nombre no está mapeado, no se adivina: lista vacía.
   *  (El segundo parámetro queda por compatibilidad: ya no se usa la categoría de Garmin, que a veces está mal.) */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  muscles(name: string, _category?: string | null): string[] {
    // Primero el mapeo del entrenador; si el ejercicio no está ahí, el catálogo.
    return specMuscles(name, this.map.get(name)?.name_es) ?? this.map.get(name)?.muscle_groups ?? [];
  }
  /** ¿Sabemos qué músculos trabaja? (los "sin mapear" se listan en Ajustes para completarlos). */
  isMapped(name: string) {
    return name !== UNKNOWN && this.muscles(name).length > 0;
  }
}

/** 1RM estimado con Epley aunque pase de 12 repeticiones: en ese caso es aproximado. */
export function e1rmAny(weight: number | null, reps: number | null): { value: number; approx: boolean } | null {
  if (!weight || weight <= 0 || !reps || reps <= 0) return null;
  return { value: reps === 1 ? weight : weight * (1 + reps / 30), approx: reps > 12 };
}

/** 1RM estimado (fórmula de Epley). Solo es confiable hasta ~12 repeticiones. */
export function e1rm(weight: number | null, reps: number | null): number | null {
  if (!weight || weight <= 0 || !reps || reps <= 0 || reps > 12) return null;
  return reps === 1 ? weight : weight * (1 + reps / 30);
}

/** Series por grupo muscular: el primer músculo del ejercicio (el principal) cuenta 1 serie
 *  y los secundarios, media. Es la forma habitual de contar "series efectivas". */
export function setsByMuscle(sessions: GymSession[], cat: Catalog) {
  const out: Record<string, number> = {};
  let unknown = 0;
  for (const s of sessions) for (const set of s.sets) {
    if (set.warmup) continue;
    const m = cat.muscles(set.exercise, set.category);
    if (!m.length) { unknown++; continue; }
    m.forEach((g, i) => { out[g] = (out[g] ?? 0) + (i === 0 ? 1 : 0.5); });
  }
  return { byMuscle: out, unknown };
}

/** Para cada músculo: qué ejercicios lo trabajaron y cuántas series (para el mapa del cuerpo). */
export function exercisesByMuscle(sessions: GymSession[], cat: Catalog) {
  const out: Record<string, Record<string, number>> = {};
  for (const s of sessions) for (const set of s.sets) {
    if (set.warmup) continue;
    for (const m of cat.muscles(set.exercise, set.category)) {
      const label = cat.label(set.exercise);
      out[m] ??= {};
      out[m][label] = (out[m][label] ?? 0) + 1;
    }
  }
  return Object.fromEntries(Object.entries(out).map(([m, ex]) =>
    [m, Object.entries(ex).sort((a, b) => b[1] - a[1]).map(([name, sets]) => ({ name, sets }))]));
}

export type ExerciseSummary = {
  name: string; sessions: number; sets: number; lastDate: string;
  bodyweight: boolean; // nunca se usó peso: se sigue por repeticiones
  bestE1rm: number | null; bestE1rmDate: string | null;
  bestWeight: number | null; bestWeightReps: number | null; bestWeightDate: string | null;
  bestReps: number | null; recentE1rm: number | null; // mejor 1RM en las últimas 4 semanas
};

/** Historial de un ejercicio sesión por sesión (para el gráfico de progresión). */
export function exerciseHistory(sessions: GymSession[], name: string) {
  return sessions
    .filter((s) => s.reviewed)
    .map((s) => {
      const sets = s.sets.filter((x) => x.exercise === name);
      if (!sets.length) return null;
      const e = Math.max(0, ...sets.map((x) => e1rm(x.weight, x.reps) ?? 0));
      const top = sets.reduce((a, b) => ((b.weight ?? 0) > (a.weight ?? 0) || ((b.weight ?? 0) === (a.weight ?? 0) && (b.reps ?? 0) > (a.reps ?? 0)) ? b : a));
      return {
        sessionId: s.id, date: s.date, sets,
        e1rm: e || null,
        topWeight: top.weight ?? 0, topReps: top.reps ?? 0,
        maxReps: Math.max(0, ...sets.map((x) => x.reps ?? 0)),
        volume: sets.reduce((v, x) => v + (x.weight ?? 0) * (x.reps ?? 0), 0),
        reps: sets.reduce((v, x) => v + (x.reps ?? 0), 0),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function summarizeExercises(sessions: GymSession[], since4w: string, cat: Catalog): ExerciseSummary[] {
  const names = new Set(sessions.filter((s) => s.reviewed).flatMap((s) => s.sets.map((x) => x.exercise)));
  names.delete(UNKNOWN);
  return [...names].map((name) => {
    const h = exerciseHistory(sessions, name);
    const withE = h.filter((x) => x.e1rm);
    const bestE = withE.reduce<(typeof h)[number] | null>((a, b) => (!a || (b.e1rm ?? 0) > (a.e1rm ?? 0) ? b : a), null);
    const bestW = h.reduce<(typeof h)[number] | null>((a, b) =>
      (!a || b.topWeight > a.topWeight || (b.topWeight === a.topWeight && b.topReps > a.topReps) ? b : a), null);
    const recent = withE.filter((x) => x.date >= since4w);
    return {
      name, sessions: h.length, sets: h.reduce((n, x) => n + x.sets.length, 0), lastDate: h.at(-1)!.date,
      bodyweight: cat.repsOnly(name) || h.every((x) => x.topWeight === 0),
      bestE1rm: bestE?.e1rm ?? null, bestE1rmDate: bestE?.date ?? null,
      bestWeight: bestW && bestW.topWeight > 0 ? bestW.topWeight : null,
      bestWeightReps: bestW?.topReps ?? null, bestWeightDate: bestW?.date ?? null,
      bestReps: Math.max(0, ...h.map((x) => x.maxReps)) || null,
      recentE1rm: recent.length ? Math.max(...recent.map((x) => x.e1rm ?? 0)) : null,
    };
  });
}

// ───────────────────────── Lectura de la base ─────────────────────────

/** Supabase devuelve como máximo 1000 filas por consulta: leemos de a páginas. */
async function selectAll<T>(q: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await q(from, from + 999);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}

export async function loadGym(supabase: SupabaseClient) {
  const sq = supabase.from("strength_sessions")
    .select("id, start_local, name, duration_s, avg_hr, sets_source, strava_activity_id, total_sets, total_reps, total_volume_kg, routine_id")
    .order("start_local", { ascending: false });

  const [{ data: sess }, { data: catRows }, { data: maps }] = await Promise.all([
    sq, supabase.from("exercise_catalog").select("name, name_es, muscle_groups"),
    supabase.from("exercise_mappings").select("source_name, catalog_name, name_es, muscle_groups"),
  ]);
  const alias = new Map(((maps ?? []) as MappingRow[]).filter((m) => m.catalog_name).map((m) => [m.source_name, m.catalog_name!]));
  const ids = (sess ?? []).map((s) => s.id);
  const setRows = ids.length ? await selectAll<{
    session_id: number; set_index: number; exercise_name: string | null; exercise_category: string | null;
    reps: number | null; weight_kg: unknown; duration_s: unknown;
  }>((from, to) => supabase.from("strength_sets")
    .select("session_id, set_index, exercise_name, exercise_category, reps, weight_kg, duration_s")
    .order("session_id").order("set_index").range(from, to)) : [];

  // Nombre de la actividad en Strava (el que vos le pusiste), si la sesión está unida.
  const stravaIds = (sess ?? []).map((s) => s.strava_activity_id).filter(Boolean) as number[];
  const { data: acts } = stravaIds.length
    ? await supabase.from("activities").select("id, name").in("id", stravaIds)
    : { data: [] as { id: number; name: string }[] };
  const actName = new Map((acts ?? []).map((a) => [a.id, a.name]));

  const bySession = new Map<number, GymSet[]>();
  for (const r of setRows) {
    const list = bySession.get(r.session_id) ?? [];
    list.push({
      index: r.set_index, exercise: ((n) => alias.get(n) ?? n)(canonical(r.exercise_name, r.exercise_category)), category: r.exercise_category,
      reps: r.reps, weight: toNum(r.weight_kg), duration: toNum(r.duration_s),
    });
    bySession.set(r.session_id, list);
  }
  for (const list of bySession.values()) markWarmups(list);

  // Las sesiones de Garmin anteriores a la última importada desde Strava tienen los nombres que adivinó
  // el reloj (muchos mal): suman al volumen, pero no a los récords ni a la progresión.
  const lastStrava = (sess ?? []).filter((s) => s.sets_source === "strava").map((s) => String(s.start_local)).sort().at(-1) ?? "";
  const sessions: GymSession[] = (sess ?? []).map((s) => ({
    id: s.id, date: String(s.start_local).slice(0, 10), time: String(s.start_local).slice(11, 16),
    name: (s.strava_activity_id && actName.get(s.strava_activity_id)) || s.name || "Fuerza",
    durationS: s.duration_s, avgHr: s.avg_hr, source: s.sets_source, stravaId: s.strava_activity_id,
    totalSets: s.total_sets ?? 0, totalReps: s.total_reps ?? 0, volume: toNum(s.total_volume_kg) ?? 0,
    sets: bySession.get(s.id) ?? [], routineId: s.routine_id ?? null,
    reviewed: s.sets_source === "strava" || String(s.start_local) > lastStrava,
  }));
  return { sessions, catalog: new Catalog((catRows ?? []) as CatalogRow[], (maps ?? []) as MappingRow[]) };
}

/** Marca como calentamiento las series con peso por debajo del 60 % de la más pesada de ese ejercicio en la sesión. */
export function markWarmups(sets: GymSet[]) {
  const top = new Map<string, number>();
  for (const s of sets) if ((s.weight ?? 0) > (top.get(s.exercise) ?? 0)) top.set(s.exercise, s.weight!);
  for (const s of sets) {
    const t = top.get(s.exercise) ?? 0;
    s.warmup = t > 0 && (s.weight ?? 0) > 0 && s.weight! < t * 0.6;
  }
}

/** Ejercicios sin mapear (no sabemos qué músculos trabajan), con cuántas series y la última vez. */
export function unmappedExercises(sessions: GymSession[], cat: Catalog) {
  const out = new Map<string, { name: string; sets: number; last: string; category: string | null }>();
  for (const s of sessions) for (const x of s.sets) {
    if (cat.isMapped(x.exercise)) continue;
    const o = out.get(x.exercise) ?? { name: x.exercise, sets: 0, last: s.date, category: x.category };
    o.sets++; if (s.date > o.last) o.last = s.date;
    out.set(x.exercise, o);
  }
  return [...out.values()].sort((a, b) => b.last.localeCompare(a.last) || b.sets - a.sets);
}
