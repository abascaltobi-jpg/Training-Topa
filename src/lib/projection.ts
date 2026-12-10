// Proyección de peso a una fecha: recta de tendencia sobre los pesajes de las últimas semanas.
// La parte de composición se ancla al último estudio ISAK (masa grasa y suma de 6 pliegues), nunca a la balanza.
import { addDays } from "./format";
import { daysBetween } from "./plan";

export type Projection = {
  perWeek: number;           // kg por semana (negativo = bajando)
  deficit: number;           // kcal por día que implica ese ritmo (7700 kcal ≈ 1 kg)
  now: number;               // peso de tendencia hoy
  end: number; low: number; high: number; // al llegar a la fecha
  /** Composición: punto de partida = último ISAK; llegada = estimación. */
  isak: { date: string; fatPct: number; fatKg: number; sum6: number | null; fatPctEnd: number; fatKgEnd: number; sum6End: number | null } | null;
  points: { date: string; trend?: number; proj?: number; band?: [number, number] }[];
  n: number; fromDate: string;
};

const KCAL_PER_KG = 7700;
const FAT_SHARE = 0.75; // en un déficit moderado, ~3/4 de lo que se baja es grasa

/** Necesita al menos 4 pesajes que cubran 10 días o más (de las últimas 4 semanas). */
export type IsakAnchor = { date: string; weight: number; fatKg: number; sum6: number | null };

export function projectWeight(
  raw: { date: string; value: number }[], today: string, target: string, anchor: IsakAnchor | null,
): Projection | null {
  const from = addDays(today, -28);
  const rows = raw.filter((r) => r.date >= from && r.date <= today);
  if (rows.length < 4 || daysBetween(rows[0].date, rows.at(-1)!.date) < 10 || target <= today) return null;
  const xs = rows.map((r) => daysBetween(from, r.date)), ys = rows.map((r) => r.value);
  const n = rows.length, mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n;
  const sxx = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  const b = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / sxx;
  const a = my - b * mx;
  const sd = Math.sqrt(ys.reduce((s, y, i) => s + (y - (a + b * xs[i])) ** 2, 0) / Math.max(1, n - 2));
  const fit = (x: number) => a + b * x;
  // Banda: error de la recta extendida hacia adelante (≈ 80 % de confianza), con un mínimo de ±0,3 kg.
  const spread = (x: number) => Math.max(0.3, 1.3 * sd * Math.sqrt(1 / n + (x - mx) ** 2 / sxx));

  const xToday = daysBetween(from, today), xEnd = daysBetween(from, target);
  const points: Projection["points"] = [];
  for (let x = 0; x <= xEnd; x++) {
    const date = addDays(from, x);
    if (x <= xToday) points.push({ date, trend: fit(x) });
    if (x >= xToday) {
      const p = points.find((q) => q.date === date) ?? (points.push({ date }), points.at(-1)!);
      p.proj = fit(x);
      p.band = [fit(x) - spread(x), fit(x) + spread(x)];
    }
  }
  const now = fit(xToday), end = fit(xEnd);
  // Desde el ISAK: lo que se bajó (o se va a bajar) de peso entre el estudio y la fecha, ~3/4 es grasa.
  // Los pliegues se escalan en proporción a la masa grasa (aproximación).
  let isak: Projection["isak"] = null;
  if (anchor && anchor.weight > 0 && anchor.fatKg > 0) {
    const fatKgEnd = Math.max(0, Math.min(anchor.fatKg, anchor.fatKg - FAT_SHARE * Math.max(0, anchor.weight - end)));
    isak = {
      date: anchor.date, fatKg: anchor.fatKg, fatPct: (anchor.fatKg / anchor.weight) * 100, sum6: anchor.sum6,
      fatKgEnd, fatPctEnd: (fatKgEnd / end) * 100, sum6End: anchor.sum6 == null ? null : anchor.sum6 * (fatKgEnd / anchor.fatKg),
    };
  }
  return {
    perWeek: b * 7, deficit: -b * KCAL_PER_KG, now, end, low: end - spread(xEnd), high: end + spread(xEnd),
    isak, points, n, fromDate: rows[0].date,
  };
}
