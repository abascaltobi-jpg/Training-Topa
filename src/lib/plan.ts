// Plan de entrenamiento: rutinas, semana tipo, fases (periodización) y objetivos.
// También calcula qué rutina fue cada sesión y qué peso te toca la próxima vez.
import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, fmt, toNum } from "./format";
import { UNKNOWN, exerciseHistory, type Catalog, type GymSession, type GymSet } from "./gym";

// ───────────── Tipos ─────────────
export type PhaseKind = "progresion" | "fuerte" | "descarga" | "taper" | "mantenimiento";
export const PHASE_KINDS: Record<PhaseKind, { label: string; hint: string }> = {
  progresion: { label: "Progresión", hint: "Cuando completás todas las repeticiones, subís el peso." },
  fuerte: { label: "Semana fuerte", hint: "Un poco más de peso y menos repeticiones." },
  descarga: { label: "Descarga", hint: "Menos peso y la mitad de las series, para recuperar." },
  taper: { label: "Taper", hint: "Mismo peso y menos series, para llegar fresco a una competencia." },
  mantenimiento: { label: "Mantenimiento", hint: "Sostener la fuerza: mismo peso y repeticiones." },
};

export type DayKind = "gym" | "cardio" | "descanso" | "otro";
export const DAY_KINDS: Record<DayKind, string> = {
  gym: "Gimnasio", cardio: "Cardio", descanso: "Descanso", otro: "Otro",
};

export type Phase = {
  id: string; name: string; kind: PhaseKind; start: string; end: string;
  goal: string | null; notes: string | null;
};
export type RoutineExercise = {
  id: string; position: number; exercise: string | null; label: string | null;
  sets: number | null; repsMin: number | null; repsMax: number | null;
  target: number | null; notes: string | null;
};
export type Routine = { id: string; name: string; notes: string | null; sort: number; exercises: RoutineExercise[] };
export type PlanDay = { weekday: number; kind: DayKind; routineId: string | null; label: string | null };
export type Goal = { id: string; title: string; due: string | null; detail: string | null; done: boolean };

export type Plan = {
  phases: Phase[]; routines: Routine[]; goals: Goal[];
  /** Semana tipo: índice = weekday (0 = domingo). */
  week: (PlanDay | null)[];
};

// ───────────── Lectura ─────────────
export async function loadPlan(supabase: SupabaseClient): Promise<Plan> {
  const [ph, ro, ex, wk, go] = await Promise.all([
    supabase.from("training_phases").select("id, name, kind, start_date, end_date, goal, notes").order("start_date"),
    supabase.from("routines").select("id, name, notes, sort").order("sort").order("name"),
    supabase.from("routine_exercises")
      .select("id, routine_id, position, exercise, label, sets, reps_min, reps_max, target_weight_kg, notes")
      .order("position"),
    supabase.from("week_plan").select("weekday, kind, routine_id, label"),
    supabase.from("goals").select("id, title, due_date, detail, done").order("due_date", { nullsFirst: false }),
  ]);
  const exercises = (ex.data ?? []).map((r) => ({
    routineId: r.routine_id as string,
    e: {
      id: r.id, position: r.position, exercise: r.exercise, label: r.label, sets: r.sets,
      repsMin: r.reps_min, repsMax: r.reps_max, target: toNum(r.target_weight_kg), notes: r.notes,
    } satisfies RoutineExercise,
  }));
  const week: (PlanDay | null)[] = Array(7).fill(null);
  for (const d of wk.data ?? []) {
    week[d.weekday] = { weekday: d.weekday, kind: d.kind, routineId: d.routine_id, label: d.label };
  }
  return {
    phases: (ph.data ?? []).map((p) => ({
      id: p.id, name: p.name, kind: p.kind, start: p.start_date, end: p.end_date, goal: p.goal, notes: p.notes,
    })),
    routines: (ro.data ?? []).map((r) => ({
      ...r, exercises: exercises.filter((x) => x.routineId === r.id).map((x) => x.e),
    })),
    goals: (go.data ?? []).map((g) => ({ id: g.id, title: g.title, due: g.due_date, detail: g.detail, done: g.done })),
    week,
  };
}

// ───────────── Fechas y fases ─────────────
export function weekdayOf(iso: string) {
  return new Date(`${iso}T12:00:00Z`).getUTCDay();
}
export function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86400000);
}
export function phaseOn(phases: Phase[], iso: string) {
  return phases.find((p) => p.start <= iso && iso <= p.end) ?? null;
}
export function nextPhase(phases: Phase[], iso: string) {
  return phases.find((p) => p.start > iso) ?? null;
}
/** Semana del plan dentro de la fase (1, 2, …). */
export function phaseWeek(p: Phase, iso: string) {
  return Math.floor(daysBetween(p.start, iso) / 7) + 1;
}

/** Nombre a mostrar de un ejercicio de la rutina. */
export function exerciseLabel(e: RoutineExercise, cat: Catalog) {
  return e.label || (e.exercise ? cat.label(e.exercise) : "Ejercicio");
}

/** "4 × 6–10" */
export function scheme(e: Pick<RoutineExercise, "sets" | "repsMin" | "repsMax">) {
  const reps = e.repsMin == null ? "máx." : e.repsMax && e.repsMax !== e.repsMin ? `${e.repsMin}–${e.repsMax}` : `${e.repsMin}`;
  return e.sets ? `${e.sets} × ${reps}` : reps;
}

export function kgText(n: number) {
  return `${fmt(n, Number.isInteger(n) ? 0 : 1)} kg`;
}

// ───────────── ¿Qué rutina fue cada sesión? ─────────────
/** Si la elegiste a mano, esa. Si no, la rutina que más ejercicios comparte con la sesión
 *  (al menos 40 % en común; si no, ninguna). */
export function routineFor(s: GymSession, routines: Routine[]): { routine: Routine; auto: boolean } | null {
  if (s.routineId) {
    const r = routines.find((x) => x.id === s.routineId);
    if (r) return { routine: r, auto: false };
  }
  const done = new Set(s.sets.map((x) => x.exercise).filter((x) => x !== UNKNOWN));
  if (!done.size) return null;
  let best: { routine: Routine; score: number } | null = null;
  for (const r of routines) {
    const planned = new Set(r.exercises.map((e) => e.exercise).filter((x): x is string => !!x));
    if (!planned.size) continue;
    const common = [...done].filter((x) => planned.has(x)).length;
    const score = common / (done.size + planned.size - common);
    if (score >= 0.4 && (!best || score > best.score)) best = { routine: r, score };
  }
  return best ? { routine: best.routine, auto: true } : null;
}

// ───────────── Sugerencia para la próxima sesión ─────────────
export type Suggestion = {
  /** Lo que hiciste la última vez. */
  last: { date: string; sessionId: number; text: string } | null;
  /** Lo que te toca: ej. "75 kg · 4 × 6". */
  target: string;
  /** Por qué. */
  why: string;
};

/** Cuánto subir y a qué redondear, según el tipo de ejercicio. */
function stepFor(name: string) {
  if (/Lateral Raise/.test(name)) return { inc: 1, round: 1 };
  if (/Dumbbell/.test(name)) return { inc: 2, round: 2 };
  if (/Deadlift|Squat|Calf|Leg Press/.test(name)) return { inc: 5, round: 2.5 };
  return { inc: 2.5, round: 2.5 };
}
const roundTo = (x: number, r: number) => Math.round(x / r) * r;

/** "70 kg: 8, 8, 7 · 75 kg: 5" — agrupa series seguidas con el mismo peso. */
export function setsText(sets: GymSet[]) {
  const parts: string[] = [];
  let cur: { w: number; reps: string[] } | null = null;
  const flush = () => { if (cur) parts.push(cur.w > 0 ? `${kgText(cur.w)}: ${cur.reps.join(", ")}` : cur.reps.join(", ")); };
  for (const s of sets) {
    const w = s.weight ?? 0;
    const r = s.reps ? String(s.reps) : s.duration ? `${Math.round(s.duration)} s` : "—";
    if (!cur || cur.w !== w) { flush(); cur = { w, reps: [r] }; } else cur.reps.push(r);
  }
  flush();
  return parts.join(" · ");
}

/** Peso de trabajo: el que más se repitió en las series (si empata, el más pesado). */
function workingWeight(sets: GymSet[]) {
  const count = new Map<number, number>();
  for (const s of sets) if (s.weight && s.weight > 0) count.set(s.weight, (count.get(s.weight) ?? 0) + 1);
  let best = 0, n = 0;
  for (const [w, c] of count) if (c > n || (c === n && w > best)) { best = w; n = c; }
  return best;
}

/** Ajusta una lista de repeticiones a la cantidad de series planificada. */
function fit(reps: number[], n: number) {
  const out = reps.slice(0, n);
  while (out.length < n) out.push(out.at(-1) ?? 0);
  return out;
}
const list = (r: number[]) => r.join(", ");

export function suggest(e: RoutineExercise, sessions: GymSession[], cat: Catalog, kind: PhaseKind, today?: string): Suggestion {
  const name = e.exercise ?? "";
  const hist = name ? exerciseHistory(sessions, name) : [];
  const lastH = hist.at(-1);
  const last = lastH ? { date: lastH.date, sessionId: lastH.sessionId, text: setsText(lastH.sets) } : null;
  const plannedSets = e.sets ?? lastH?.sets.length ?? 3;
  const rMin = e.repsMin, rMax = e.repsMax ?? e.repsMin;
  const repsRange = rMin == null ? "al máximo" : rMax && rMax !== rMin ? `${rMin}–${rMax}` : `${rMin}`;
  const fewer = (f: number) => Math.max(1, Math.round(plannedSets * f));

  // Sin registros: lo que dice el plan
  if (!lastH) {
    return {
      last: null,
      target: `${e.target ? `${kgText(e.target)} · ` : ""}${plannedSets} × ${repsRange}`,
      why: "Todavía no hay registros de este ejercicio: arrancá con lo del plan.",
    };
  }

  const r = core(lastH.sets, name, cat, kind, plannedSets, rMin, rMax, repsRange, fewer);
  // Si hace mucho que no lo hacés, avisar
  const ago = today ? daysBetween(lastH.date, today) : 0;
  if (ago > 35) r.why = `Hace ${Math.floor(ago / 7)} semanas que no lo hacés: arrancá más tranqui. ${r.why}`;
  return { last, ...r };
}

function core(
  sets: GymSet[], name: string, cat: Catalog, kind: PhaseKind, plannedSets: number,
  rMin: number | null, rMax: number | null, repsRange: string, fewer: (f: number) => number,
): { target: string; why: string } {
  const W = workingWeight(sets);
  const { inc, round } = stepFor(name);

  // ── Peso corporal o abdominales: se progresa en repeticiones (o en segundos) ──
  if (W === 0 || cat.repsOnly(name)) {
    const reps = sets.map((s) => s.reps ?? 0).filter((x) => x > 0);
    if (!reps.length) {
      const secs = Math.max(0, ...sets.map((s) => s.duration ?? 0));
      const t = secs ? Math.round(secs) : null;
      switch (kind) {
        case "descarga": return { target: `${fewer(0.5)} × ${t ? `${Math.round(t * 0.7)} s` : "suave"}`, why: "Descarga: menos series y más cortas." };
        case "taper": return { target: `${fewer(0.6)} × ${t ? `${t} s` : "igual"}`, why: "Taper: menos series, misma duración." };
        case "mantenimiento": return { target: `${plannedSets} × ${t ? `${t} s` : "igual que la última"}`, why: "Mantenimiento: sostené la duración." };
        default: return { target: `${plannedSets} × ${t ? `${t + 5} s` : "un poco más"}`, why: "Sumá unos 5 segundos por serie." };
      }
    }
    const best = Math.max(...reps);
    const atTop = rMax != null && reps.length >= plannedSets && reps.every((x) => x >= rMax);
    switch (kind) {
      case "descarga":
        return { target: `${fewer(0.5)} × ${Math.max(1, Math.round(best * 0.7))}`, why: "Descarga: la mitad de las series y lejos del fallo." };
      case "taper":
        return { target: `${fewer(0.6)} × ${best}`, why: "Taper: menos series, mismas repeticiones." };
      case "mantenimiento":
        return { target: `reps: ${list(fit(reps, plannedSets))}`, why: "Mantenimiento: igualá lo de la última vez." };
      default:
        if (atTop) return { target: `${plannedSets} × ${rMin ?? best}, más difícil`, why: `Ya llegás a ${rMax} en todas: subí la dificultad (lastre, más altura o una variante más difícil).` };
        return {
          target: `reps: ${list(fit(reps, plannedSets).map((x) => (rMax ? Math.min(x + 1, rMax) : x + 1)))}`,
          why: "Una repetición más que la última vez en cada serie.",
        };
    }
  }

  // ── Con peso: doble progresión ──
  const work = sets.filter((s) => (s.weight ?? 0) === W).map((s) => s.reps ?? 0);
  const allAtTop = rMax != null && work.length >= Math.ceil(plannedSets / 2) && work.every((x) => x >= rMax);
  const belowRange = rMin != null && Math.max(...work) < rMin;
  const up = roundTo(W + inc, round);
  const down = Math.max(round, roundTo(W - inc, round));
  switch (kind) {
    case "descarga": {
      const d = Math.min(W, roundTo(W * 0.9, round));
      return {
        target: `${kgText(d)} · ${fewer(0.5)} × ${rMin ?? Math.min(...work)}`,
        why: d < W ? "Descarga: 90 % del peso y la mitad de las series, sin llegar al fallo."
          : "Descarga: mismo peso (no hay uno intermedio), la mitad de las series y sin llegar al fallo.",
      };
    }
    case "taper":
      return { target: `${kgText(W)} · ${fewer(0.6)} × ${rMin ?? Math.min(...work)}`, why: "Taper: mismo peso, menos series. La idea es llegar fresco." };
    case "fuerte":
      return { target: `${kgText(up)} · ${plannedSets} × ${rMin ?? Math.max(1, Math.min(...work) - 2)}`, why: "Semana fuerte: subí el peso y apuntá a la parte baja del rango." };
    case "mantenimiento":
      if (belowRange) {
        return { target: `${kgText(down)} · ${plannedSets} × ${rMin}`, why: `Con ${kgText(W)} no llegaste a ${rMin} reps: bajá un poco para entrar en el rango ${repsRange}.` };
      }
      return {
        target: `${kgText(W)} × ${list(fit(work, plannedSets))}`,
        why: allAtTop
          ? `Mantenimiento: igualá lo de la última vez. Ya llegaste a ${rMax} en todas: si te sentís bien, probá ${kgText(up)}.`
          : "Mantenimiento: igualá peso y repeticiones de la última vez.",
      };
    default:
      if (allAtTop) {
        return { target: `${kgText(up)} · ${plannedSets} × ${rMin}`, why: `Completaste ${rMax} reps en todas las series: subí el peso y volvé a ${rMin}.` };
      }
      if (belowRange) {
        return { target: `${kgText(down)} · ${plannedSets} × ${rMin}`, why: `Con ${kgText(W)} no llegaste a ${rMin} reps: bajá un poco para entrar en el rango ${repsRange}.` };
      }
      return {
        target: `${kgText(W)} × ${list(fit(work, plannedSets).map((x) => (rMax ? Math.min(x + 1, rMax) : x + 1)))}`,
        why: rMax ? `Mismo peso, una repetición más por serie. Cuando llegues a ${rMax} en todas, subís.` : "Mismo peso, una repetición más por serie.",
      };
  }
}

/** Fases que tocan una semana (para el calendario). */
export function phasesInRange(phases: Phase[], from: string, days: number) {
  const to = addDays(from, days - 1);
  return phases.filter((p) => p.start <= to && p.end >= from);
}

// ───────────────────────── Recuperación → intensidad del día ─────────────────────────

/** De más suave a más exigente. El semáforo de recuperación baja la sugerencia por esta escalera. */
const LADDER: PhaseKind[] = ["descarga", "taper", "mantenimiento", "progresion", "fuerte"];

/** Si la recuperación está en amarillo baja un escalón; en rojo, dos. */
export function kindForToday(kind: PhaseKind, level: "ok" | "warn" | "bad" | null | undefined) {
  const steps = level === "bad" ? 2 : level === "warn" ? 1 : 0;
  const i = LADDER.indexOf(kind);
  const adjusted = steps ? LADDER[Math.max(0, i - steps)] : kind;
  return {
    kind: adjusted,
    note: adjusted !== kind
      ? `Por la recuperación, hoy la sugerencia baja de ${PHASE_KINDS[kind].label.toLowerCase()} a ${PHASE_KINDS[adjusted].label.toLowerCase()}.`
      : null,
  };
}
