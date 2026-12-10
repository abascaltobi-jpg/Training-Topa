// Cuentas de nutrición para la pantalla de Nutrición: promedios, adherencia a proteína y balance.
// Funciones puras (sin base de datos) para poder chequearlas a mano.
import { addDays } from "./format";
import { weekStart } from "./training";

export type Totals = { kcal: number; f: number; c: number; p: number };
export type Target = Totals;
type MealLike = { date: string; kcal: number | null; f: number | null; c: number | null; p: number | null };

/** Totales por día (solo días con al menos una comida cargada). */
export function totalsByDay(meals: MealLike[]): Map<string, Totals> {
  const out = new Map<string, Totals>();
  for (const m of meals) {
    const t = out.get(m.date) ?? { kcal: 0, f: 0, c: 0, p: 0 };
    t.kcal += m.kcal ?? 0; t.f += m.f ?? 0; t.c += m.c ?? 0; t.p += m.p ?? 0;
    out.set(m.date, t);
  }
  return out;
}

/** Días cerrados de la ventana: los `n` días anteriores a hoy (hoy todavía no terminó y no cuenta). */
export const closedDays = (today: string, n: number) => Array.from({ length: n }, (_, i) => addDays(today, -n + i));

/** Promedio de lo comido y del objetivo en los días cerrados con comidas cargadas. */
export function averages(byDay: Map<string, Totals>, targetOf: (d: string) => Target, today: string, n: number) {
  const days = closedDays(today, n).filter((d) => byDay.has(d));
  if (!days.length) return { days: 0, of: n, eaten: null, target: null };
  const avg = (f: (d: string) => Totals) => {
    const s = days.reduce((a, d) => { const t = f(d); return { kcal: a.kcal + t.kcal, f: a.f + t.f, c: a.c + t.c, p: a.p + t.p }; }, { kcal: 0, f: 0, c: 0, p: 0 });
    return { kcal: s.kcal / days.length, f: s.f / days.length, c: s.c / days.length, p: s.p / days.length };
  };
  return { days: days.length, of: n, eaten: avg((d) => byDay.get(d)!), target: avg(targetOf) };
}

/** Proteína "en meta": al menos el 95 % del objetivo del día. */
export const PROTEIN_OK = 0.95;

/** Adherencia a proteína en los últimos `n` días cerrados: % de días en meta (sobre los días cargados) y rachas.
 *  Un día sin comidas cargadas corta la racha. Si hoy ya llegaste, hoy suma a la racha actual. */
export function proteinAdherence(byDay: Map<string, Totals>, targetP: (d: string) => number, today: string, n = 30) {
  const met = (d: string) => { const t = byDay.get(d); return t ? t.p >= targetP(d) * PROTEIN_OK : null; };
  const days = closedDays(today, n).map((d) => ({ date: d, met: met(d), p: byDay.get(d)?.p ?? null, target: targetP(d) }));
  const logged = days.filter((d) => d.met !== null);
  const ok = logged.filter((d) => d.met).length;
  let best = 0, run = 0;
  for (const d of days) { run = d.met ? run + 1 : 0; best = Math.max(best, run); }
  let current = 0;
  for (let i = days.length - 1; i >= 0 && days[i].met; i--) current++;
  const todayMet = met(today) === true;
  if (todayMet) current++;
  return { days, logged: logged.length, ok, pct: logged.length ? ok / logged.length : null, current, best: Math.max(best, current), todayMet };
}

/** Balance (comido − gastado) por día cerrado con los dos datos, y promedio por semana (lunes a domingo). */
export function energyBalance(byDay: Map<string, Totals>, burn: Map<string, number>, today: string, n = 28) {
  const days = closedDays(today, n).filter((d) => byDay.has(d) && burn.has(d))
    .map((d) => ({ date: d, eat: byDay.get(d)!.kcal, burn: burn.get(d)!, diff: byDay.get(d)!.kcal - burn.get(d)! }));
  const weeks = new Map<string, number[]>();
  for (const d of days) weeks.set(weekStart(d.date), [...(weeks.get(weekStart(d.date)) ?? []), d.diff]);
  const weekly = [...weeks].sort(([a], [b]) => b.localeCompare(a))
    .map(([start, xs]) => ({ start, days: xs.length, avg: xs.reduce((s, x) => s + x, 0) / xs.length }));
  return { days, weekly };
}
