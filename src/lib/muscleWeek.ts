// Series por grupo muscular, semana por semana (lunes a domingo), con qué ejercicios aportó cada una.
import { addDays } from "./format";
import type { Catalog, GymSession } from "./gym";

export const GROUPS: { key: string; label: string; muscles: string[]; zone: "sup" | "pierna" | "abs" | "extra" }[] = [
  { key: "pecho", label: "Pecho", muscles: ["Chest"], zone: "sup" },
  { key: "espalda", label: "Espalda", muscles: ["Lats", "Trapezius"], zone: "sup" },
  { key: "hombros", label: "Hombros", muscles: ["Shoulders"], zone: "sup" },
  { key: "biceps", label: "Bíceps", muscles: ["Biceps"], zone: "sup" },
  { key: "triceps", label: "Tríceps", muscles: ["Triceps"], zone: "sup" },
  { key: "cuadriceps", label: "Cuádriceps", muscles: ["Quadriceps"], zone: "pierna" },
  { key: "isquios", label: "Isquios", muscles: ["Hamstrings"], zone: "pierna" },
  { key: "gluteos", label: "Glúteos", muscles: ["Glutes"], zone: "pierna" },
  { key: "gemelos", label: "Gemelos", muscles: ["Calves"], zone: "pierna" },
  { key: "abs", label: "Abs", muscles: ["Abdominals"], zone: "abs" },
  // Sin franja recomendada propia: se muestra, pero no se marca como bajo
  { key: "aductores", label: "Aductores", muscles: ["Adductors"], zone: "extra" },
];

export type GroupWeek = { sets: number; exercises: { name: string; sets: number }[] };
export type MuscleWeek = { start: string; groups: Record<string, GroupWeek>; unmapped: number; sports?: { name: string; minutes: number }[] };

/** Cuenta series efectivas: el músculo principal del ejercicio suma 1 y cada secundario ½.
 *  Si un ejercicio toca dos músculos del mismo grupo (ej. dorsales y trapecio), cuenta una sola vez, con el mayor valor. */
export function muscleWeeks(sessions: GymSession[], cat: Catalog, lastWeekStart: string, weeks = 4): MuscleWeek[] {
  const out: MuscleWeek[] = [];
  for (let w = weeks - 1; w >= 0; w--) {
    const start = addDays(lastWeekStart, -7 * w), end = addDays(start, 6);
    const acc: Record<string, Map<string, number>> = Object.fromEntries(GROUPS.map((g) => [g.key, new Map()]));
    let unmapped = 0;
    for (const s of sessions) {
      if (s.date < start || s.date > end) continue;
      for (const set of s.sets) {
        if (set.warmup) continue;
        const ms = cat.muscles(set.exercise, set.category);
        if (!ms.length) { unmapped++; continue; }
        for (const g of GROUPS) {
          const hits = ms.map((m, i) => (g.muscles.includes(m) ? (i === 0 ? 1 : 0.5) : 0));
          const v = Math.max(0, ...hits);
          if (!v) continue;
          const label = cat.label(set.exercise);
          acc[g.key].set(label, (acc[g.key].get(label) ?? 0) + v);
        }
      }
    }
    out.push({
      start, unmapped,
      groups: Object.fromEntries(GROUPS.map((g) => {
        const ex = [...acc[g.key]].map(([name, sets]) => ({ name, sets })).sort((a, b) => b.sets - a.sets);
        return [g.key, { sets: ex.reduce((n, e) => n + e.sets, 0), exercises: ex }];
      })),
    });
  }
  return out;
}
