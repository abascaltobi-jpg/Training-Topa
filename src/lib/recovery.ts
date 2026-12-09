// Recuperación: sueño, HRV, FC en reposo y Body Battery que trae Garmin cada día,
// y un semáforo propio de "cómo llegás hoy" armado con reglas simples y explicadas.
import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays } from "./format";

export type Day = {
  date: string;
  sleepS: number | null; deepS: number | null; lightS: number | null; remS: number | null; awakeS: number | null;
  sleepScore: number | null;
  hrv: number | null; hrvWeek: number | null; hrvStatus: string | null; hrvLow: number | null; hrvHigh: number | null;
  rhr: number | null; bbHigh: number | null; bbLow: number | null; bbCharged: number | null;
  stress: number | null; steps: number | null;
};

export const HRV_STATUS: Record<string, string> = {
  BALANCED: "Equilibrado", UNBALANCED: "Desequilibrado", LOW: "Bajo", POOR: "Muy bajo",
};

export async function loadRecovery(supabase: SupabaseClient, fromISO: string): Promise<Day[]> {
  const { data } = await supabase.from("garmin_daily")
    .select("day, sleep_seconds, deep_sleep_seconds, light_sleep_seconds, rem_sleep_seconds, awake_seconds, sleep_score, hrv_last_night, hrv_weekly_avg, hrv_status, hrv_baseline_low, hrv_baseline_high, resting_hr, body_battery_high, body_battery_low, body_battery_charged, stress_avg, steps")
    .gte("day", fromISO).order("day", { ascending: true });
  return (data ?? []).map((r) => ({
    date: r.day, sleepS: r.sleep_seconds, deepS: r.deep_sleep_seconds, lightS: r.light_sleep_seconds,
    remS: r.rem_sleep_seconds, awakeS: r.awake_seconds, sleepScore: r.sleep_score,
    hrv: r.hrv_last_night, hrvWeek: r.hrv_weekly_avg, hrvStatus: r.hrv_status,
    hrvLow: r.hrv_baseline_low, hrvHigh: r.hrv_baseline_high, rhr: r.resting_hr,
    bbHigh: r.body_battery_high, bbLow: r.body_battery_low, bbCharged: r.body_battery_charged,
    stress: r.stress_avg, steps: r.steps,
  }));
}

/** Promedio de un campo en los días [desde, hasta] (ignora días sin dato). */
export function avgOf(days: Day[], key: keyof Day, from: string, to: string): number | null {
  const v = days.filter((d) => d.date >= from && d.date <= to).map((d) => d[key]).filter((x): x is number => typeof x === "number");
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

export type Level = "ok" | "warn" | "bad";
export type Signal = { label: string; level: Level; text: string };

/** Señales de hoy y conclusión. Cada regla es simple y se muestra tal cual, para que se entienda por qué. */
export function readiness(days: Day[], today: string) {
  const d = days.at(-1);
  if (!d || d.date < addDays(today, -1)) return null; // sin dato de anoche
  const signals: Signal[] = [];

  if (d.hrv !== null) {
    if (d.hrvLow !== null && d.hrv < d.hrvLow) {
      signals.push({ label: "HRV", level: "bad", text: `${d.hrv} ms, por debajo de tu rango normal (${d.hrvLow}–${d.hrvHigh}). El cuerpo todavía está cargado.` });
    } else if (d.hrvWeek !== null && d.hrv < d.hrvWeek * 0.85) {
      signals.push({ label: "HRV", level: "warn", text: `${d.hrv} ms, bastante abajo de tu promedio de la semana (${d.hrvWeek}).` });
    } else {
      signals.push({ label: "HRV", level: "ok", text: `${d.hrv} ms, dentro de lo normal para vos.` });
    }
  }
  const rhr30 = avgOf(days, "rhr", addDays(d.date, -30), addDays(d.date, -1));
  if (d.rhr !== null && rhr30 !== null) {
    const diff = d.rhr - rhr30;
    signals.push(diff >= 5
      ? { label: "FC en reposo", level: "bad", text: `${d.rhr} lpm, ${Math.round(diff)} más que tu promedio del mes (${Math.round(rhr30)}). Puede ser cansancio, estrés o algo que se viene.` }
      : diff >= 3
        ? { label: "FC en reposo", level: "warn", text: `${d.rhr} lpm, un poco arriba de tu promedio del mes (${Math.round(rhr30)}).` }
        : { label: "FC en reposo", level: "ok", text: `${d.rhr} lpm, normal (promedio del mes ${Math.round(rhr30)}).` });
  }
  if (d.sleepS !== null) {
    const h = d.sleepS / 3600;
    const hs = `${Math.floor(h)} h ${String(Math.round((h % 1) * 60)).padStart(2, "0")} min`;
    signals.push(h < 6 || (d.sleepScore !== null && d.sleepScore < 50)
      ? { label: "Sueño", level: "bad", text: `${hs}${d.sleepScore !== null ? ` (puntaje ${d.sleepScore})` : ""}. Dormiste poco.` }
      : h < 7 || (d.sleepScore !== null && d.sleepScore < 70)
        ? { label: "Sueño", level: "warn", text: `${hs}${d.sleepScore !== null ? ` (puntaje ${d.sleepScore})` : ""}. Algo corto: lo ideal es 7 a 9 horas.` }
        : { label: "Sueño", level: "ok", text: `${hs}${d.sleepScore !== null ? ` (puntaje ${d.sleepScore})` : ""}. Buen descanso.` });
  }
  if (d.bbHigh !== null) {
    signals.push(d.bbHigh < 40
      ? { label: "Body Battery", level: "bad", text: `Arrancaste el día en ${d.bbHigh}: la batería no se recargó.` }
      : d.bbHigh < 65
        ? { label: "Body Battery", level: "warn", text: `Arrancaste el día en ${d.bbHigh}: recarga a medias.` }
        : { label: "Body Battery", level: "ok", text: `Arrancaste el día en ${d.bbHigh}: bien recargado.` });
  }

  const bad = signals.filter((s) => s.level === "bad").length;
  const warn = signals.filter((s) => s.level === "warn").length;
  const verdict: { level: Level; title: string; text: string } =
    bad >= 2 ? { level: "bad", title: "Priorizá recuperar", text: "Varias señales en rojo: hoy conviene una sesión suave (técnica, movilidad, cardio tranquilo) o descanso." }
      : bad === 1 || warn >= 2 ? { level: "warn", title: "Entrená, pero con ojo", text: "Hay alguna señal floja: hacé la sesión planeada sin buscar récords y escuchá al cuerpo." }
        : { level: "ok", title: "Listo para entrenar", text: "Las señales están bien: buen día para la sesión fuerte o para apretar en las series." };
  return { day: d, signals, verdict };
}
