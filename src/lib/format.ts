// Funciones chiquitas para leer números y mostrar fechas al estilo argentino.

const TZ = "America/Argentina/Buenos_Aires";

/** Fecha de hoy en Argentina, formato AAAA-MM-DD (como la guarda la base). */
export function todayISO(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
}

/** Suma (o resta) días a una fecha AAAA-MM-DD. */
export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "2026-12-09" → "9/12/26" */
export function shortDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${Number(d)}/${Number(m)}/${y.slice(2)}`;
}

/** "2026-12-09" → "miércoles 9 de diciembre" */
export function longDate(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("es-AR", {
    weekday: "long", day: "numeric", month: "long", timeZone: "UTC",
  });
}

/** Muestra un número con coma decimal; "—" si no hay dato. */
export function fmt(n: number | null | undefined, decimals = 1): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return n.toLocaleString("es-AR", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

/** Diferencia con signo: "+0,4" / "−1,2". */
export function fmtDelta(n: number | null | undefined, decimals = 1): string | null {
  if (n === null || n === undefined || Number.isNaN(n)) return null;
  const sign = n > 0 ? "+" : n < 0 ? "−" : "±";
  return `${sign}${fmt(Math.abs(n), decimals)}`;
}

/** La base devuelve los números decimales como texto: esto los pasa a número. */
export function toNum(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** Día de comida: lo que comés hasta las 4 de la mañana cuenta para el día anterior. */
export function foodDayISO(): string {
  const h = Number(new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }).format(new Date()));
  const today = todayISO();
  return h < 4 ? addDays(today, -1) : today;
}

/** Hora actual en Argentina, "HH:MM". */
export function nowTimeAR(): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
}
