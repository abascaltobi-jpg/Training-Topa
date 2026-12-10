// Cuentas para Progreso: correlaciones, rachas y resumen por semana. Funciones puras.
import { addDays } from "./format";
import { weekStart } from "./training";
import type { Totals } from "./nutritionStats";

/** Correlación de Pearson (r entre −1 y 1). Null si hay menos de 3 pares o no hay variación. */
export function pearson(pairs: { x: number; y: number }[]): number | null {
  const n = pairs.length;
  if (n < 3) return null;
  const mx = pairs.reduce((s, p) => s + p.x, 0) / n, my = pairs.reduce((s, p) => s + p.y, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (const p of pairs) { sxy += (p.x - mx) * (p.y - my); sxx += (p.x - mx) ** 2; syy += (p.y - my) ** 2; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}

export const strength = (r: number) => { const a = Math.abs(r); return a < 0.3 ? "débil o nula" : a < 0.6 ? "moderada" : "fuerte"; };

const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** Sueño de la noche anterior vs rendimiento en el gym. Rendimiento = volumen de la sesión contra la mediana
 *  de las sesiones de esa misma rutina (100 % = una sesión típica). Solo rutinas con 3 sesiones o más. */
export function sleepVsGym(
  sessions: { date: string; volume: number; group: string }[], sleepByDay: Map<string, number>,
) {
  const byGroup = new Map<string, number[]>();
  for (const s of sessions) if (s.volume > 0) byGroup.set(s.group, [...(byGroup.get(s.group) ?? []), s.volume]);
  const pts: { x: number; y: number; date: string; label: string }[] = [];
  for (const s of sessions) {
    const vols = byGroup.get(s.group) ?? [];
    const sleep = sleepByDay.get(s.date);
    if (vols.length < 3 || s.volume <= 0 || sleep == null) continue;
    pts.push({ x: Math.round((sleep / 3600) * 10) / 10, y: Math.round((s.volume / median(vols)) * 100), date: s.date, label: s.group });
  }
  return { points: pts, r: pearson(pts) };
}

/** Balance promedio de cada semana vs cuánto cambió el peso (promedio de esa semana → promedio de la siguiente).
 *  Semanas con al menos 3 días de balance y pesajes en las dos semanas. */
export function deficitVsWeight(balanceDays: { date: string; diff: number }[], weights: { date: string; value: number }[]) {
  const wk = (xs: { date: string }[]) => [...new Set(xs.map((x) => weekStart(x.date)))];
  const avgW = (ws: string) => { const xs = weights.filter((w) => weekStart(w.date) === ws); return xs.length ? xs.reduce((s, w) => s + w.value, 0) / xs.length : null; };
  const pts: { x: number; y: number; date: string; label: string }[] = [];
  for (const ws of wk(balanceDays)) {
    const ds = balanceDays.filter((d) => weekStart(d.date) === ws);
    const a = avgW(ws), b = avgW(addDays(ws, 7));
    if (ds.length < 3 || a == null || b == null) continue;
    pts.push({ x: Math.round(ds.reduce((s, d) => s + d.diff, 0) / ds.length), y: Math.round((b - a) * 100) / 100, date: ws, label: `semana del ${ws.slice(8)}/${ws.slice(5, 7)}` });
  }
  return { points: pts, r: pearson(pts) };
}

/** Días seguidos con comidas cargadas, contando hasta hoy (si hoy todavía no cargaste nada, cuenta hasta ayer). */
export function loggingStreak(byDay: Map<string, Totals>, today: string) {
  let d = byDay.has(today) ? today : addDays(today, -1), n = 0;
  while (byDay.has(d)) { n++; d = addDays(d, -1); }
  return n;
}

/** Días con entrenamiento (cualquier actividad o sesión de gym) y semanas seguidas con 3 días o más. */
export function trainingStreaks(trainDays: Set<string>, today: string) {
  const inLast = (n: number) => [...trainDays].filter((d) => d > addDays(today, -n) && d <= today).length;
  let ws = weekStart(today);
  // La semana en curso suma si ya llegó a 3; si no, se empieza a contar desde la anterior.
  const count = (w: string) => [...trainDays].filter((d) => weekStart(d) === w).length;
  if (count(ws) < 3) ws = addDays(ws, -7);
  let weeks = 0;
  while (count(ws) >= 3) { weeks++; ws = addDays(ws, -7); }
  return { last7: inLast(7), last30: inLast(30), weeks3: weeks };
}
