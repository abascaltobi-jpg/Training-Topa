// Objetivo nutricional del día según el TIPO de día del plan (entreno / descanso).
// Proteína = g por kg de tu peso actual; grasa fija (con un piso por kg); los carbos completan las calorías.
// Orden de macros siempre: grasas, carbos, proteínas.
import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, toNum } from "./format";
import { weekdayOf, type PlanDay } from "./plan";
import { effectiveDay, loadEvents, loadOverrides, occurrences, type Occurrence, type Overrides } from "./events";

export type NutritionPlan = { kcalTrain: number; kcalRest: number; protPerKg: number; fatG: number; fatMinPerKg: number };
export const DEFAULT_PLAN: NutritionPlan = { kcalTrain: 1850, kcalRest: 1650, protPerKg: 1.9, fatG: 55, fatMinPerKg: 0.8 };
export type DayKindN = "entreno" | "descanso";
export type DayTarget = { kind: DayKindN; label: string | null; kcal: number; f: number; c: number; p: number; weight: number | null };

export async function loadNutritionPlan(sb: SupabaseClient): Promise<NutritionPlan> {
  const { data } = await sb.from("nutrition_plan").select("kcal_train, kcal_rest, protein_g_per_kg, fat_g, fat_min_g_per_kg").maybeSingle();
  if (!data) return DEFAULT_PLAN;
  return {
    kcalTrain: data.kcal_train, kcalRest: data.kcal_rest, protPerKg: toNum(data.protein_g_per_kg) ?? 1.9,
    fatG: data.fat_g, fatMinPerKg: toNum(data.fat_min_g_per_kg) ?? 0.8,
  };
}

/** Un solo pesaje por día: el primero de la mañana (menor hora; si no tiene hora, el primero que se cargó). */
export function dailyWeights<T extends { measured_on: string; measured_at?: string | null; created_at?: string | null }>(rows: T[]): T[] {
  const by = new Map<string, T>();
  const key = (r: T) => `${r.measured_at ?? "99:99"}|${r.created_at ?? ""}`;
  for (const r of rows) {
    const cur = by.get(r.measured_on);
    if (!cur || key(r) < key(cur)) by.set(r.measured_on, r);
  }
  return [...by.values()].sort((a, b) => a.measured_on.localeCompare(b.measured_on));
}

/** Peso actual para calcular la proteína: promedio de los últimos 7 días de pesajes; si no hay, el último; si no, el de la antropometría. */
export async function currentWeight(sb: SupabaseClient, today: string): Promise<number | null> {
  const [{ data: w }, { data: a }] = await Promise.all([
    sb.from("weigh_ins").select("measured_on, measured_at, created_at, weight_kg").order("measured_on", { ascending: false }).limit(40),
    sb.from("anthropometry").select("weight_kg").order("measured_on", { ascending: false }).limit(1),
  ]);
  const days = dailyWeights((w ?? []) as { measured_on: string; measured_at: string | null; created_at: string; weight_kg: unknown }[]);
  if (days.length) {
    const last = days.at(-1)!.measured_on;
    const win = days.filter((d) => d.measured_on > addDays(last, -7) && d.measured_on <= today);
    const v = (win.length ? win : [days.at(-1)!]).map((d) => toNum(d.weight_kg)!);
    return v.reduce((s, x) => s + x, 0) / v.length;
  }
  return toNum(a?.[0]?.weight_kg);
}

/** Entreno si el plan dice gimnasio, cardio u otro; descanso si dice descanso. Sin plan: entreno.
 *  Un evento del calendario que reemplaza el plan (ej. carrera, o "descanso" puntual) manda ese día. */
export function dayKindN(week: (PlanDay | null)[], date: string, occ: Occurrence[] = [], ov: Overrides = new Map()): DayKindN {
  if (ov.has(date) || occ.some((o) => o.on === date && o.replacesPlan)) return effectiveDay(week, occ, date, ov).kind === "descanso" ? "descanso" : "entreno";
  return week[weekdayOf(date)]?.kind === "descanso" ? "descanso" : "entreno";
}

export function targetFor(np: NutritionPlan, kind: DayKindN, weight: number | null, label: string | null = null): DayTarget {
  const kcal = kind === "descanso" ? np.kcalRest : np.kcalTrain;
  const p = Math.round(np.protPerKg * (weight ?? 70));
  // Grasa: la fija, salvo que el piso por kg (con 2 g de margen) quede por encima.
  const f = Math.max(np.fatG, weight ? Math.round(np.fatMinPerKg * weight) - 2 : 0);
  const c = Math.max(0, Math.round((kcal - 9 * f - 4 * p) / 4));
  return { kind, label, kcal, f, c, p, weight };
}

/** Lo necesario para calcular el objetivo de cualquier día. */
export async function nutritionContext(sb: SupabaseClient, today: string, week: (PlanDay | null)[]) {
  const from = addDays(today, -400), to = addDays(today, 60);
  const [np, weight, events, ov] = await Promise.all([loadNutritionPlan(sb), currentWeight(sb, today), loadEvents(sb, from, to), loadOverrides(sb, from, to)]);
  const occ = occurrences(events, from, to);
  return {
    plan: np, weight,
    forDate: (date: string, label: string | null = null) => targetFor(np, dayKindN(week, date, occ, ov), weight, label),
  };
}
