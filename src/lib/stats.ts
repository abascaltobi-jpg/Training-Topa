import { addDays } from "./format";

/** Promedio móvil por calendario: para cada día, promedia los registros de los últimos `days` días. */
export function movingAverage<T extends { date: string; value: number }>(rows: T[], days = 7) {
  return rows.map((r) => {
    const from = addDays(r.date, -(days - 1));
    const win = rows.filter((x) => x.date >= from && x.date <= r.date);
    return { ...r, avg: win.reduce((s, x) => s + x.value, 0) / win.length };
  });
}

/** Último valor de `avg` en o antes de una fecha. */
export function avgAt(rows: { date: string; avg: number }[], iso: string): number | null {
  const before = rows.filter((r) => r.date <= iso);
  return before.length ? before[before.length - 1].avg : null;
}
