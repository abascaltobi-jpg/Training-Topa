// Media móvil de peso: promedio de los pesajes de los 7 días calendario hasta cada fecha
// (mínimo 2 pesajes en la ventana). La usan la tendencia de peso y la tarjeta de Hoy.
export type Raw = { date: string; value: number };
export const DAY = 86400e3;
export const ts = (iso: string) => Date.parse(`${iso}T12:00:00Z`);
export const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

export function withAvg(raw: Raw[]) {
  return raw.map((r) => {
    const from = iso(ts(r.date) - 6 * DAY);
    const win = raw.filter((x) => x.date >= from && x.date <= r.date);
    return { ...r, t: ts(r.date), avg: win.length >= 2 ? win.reduce((s, x) => s + x.value, 0) / win.length : null };
  });
}
/** Fecha de la última media disponible (puede ser anterior al último pesaje si después hubo uno solo). */
export const avgDateAt = (rows: ReturnType<typeof withAvg>, d: string) => [...rows].reverse().find((r) => r.date <= d && r.avg != null)?.date ?? null;
/** Última media disponible en o antes de una fecha. */
export const avgAt = (rows: ReturnType<typeof withAvg>, d: string) => [...rows].reverse().find((r) => r.date <= d && r.avg != null)?.avg ?? null;

/** Media actual y cambio contra hace `days` días (null si no hay datos que cubran ese período). */
export function avgDelta(rows: ReturnType<typeof withAvg>, days: number) {
  const last = rows.at(-1);
  if (!last) return { cur: null, delta: null };
  const cur = avgAt(rows, last.date);
  const refDate = iso(last.t - days * DAY);
  const ref = avgAt(rows, refDate);
  return { cur, delta: cur != null && ref != null && rows[0].date <= refDate ? cur - ref : null };
}
