// Carga de entrenamiento: ACWR y modelo de estado físico / fatiga / forma.
//
// Carga de cada actividad = "Esfuerzo relativo" de Strava (se calcula con el pulso, sirve para
// cualquier deporte, gimnasio incluido). Si una actividad no lo tiene, se estima con la duración
// y tu propio promedio de esfuerzo por minuto en ese deporte.
import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays } from "./format";

export type LoadActivity = { date: string; sport: string; minutes: number; effort: number | null; load: number; estimated: boolean; name: string | null; km: number };
export type LoadDay = {
  date: string; load: number;
  acute: number;          // suma de los últimos 7 días
  chronic: number | null; // promedio semanal de los últimos 28 días (null si no hay 28 días de historia)
  acwr: number | null;
  ctl: number; atl: number; tsb: number; // estado físico (42 d), fatiga (7 d), forma (= físico − fatiga, con los valores de ayer)
};

const FALLBACK_PER_MIN: Record<string, number> = { Run: 1.0, TrailRun: 1.1, Ride: 0.6, WeightTraining: 0.5, Walk: 0.2 };

export async function loadActivities(supabase: SupabaseClient): Promise<LoadActivity[]> {
  const { data } = await supabase.from("activities")
    .select("start_date_local, sport_type, moving_time_s, suffer_score, name, distance_m")
    .order("start_date_local", { ascending: true }).limit(5000);
  const rows = (data ?? []).map((r) => ({
    date: String(r.start_date_local).slice(0, 10), sport: r.sport_type ?? "Otro", name: r.name as string | null,
    minutes: (r.moving_time_s ?? 0) / 60, effort: r.suffer_score == null ? null : Number(r.suffer_score),
    km: (Number(r.distance_m) || 0) / 1000,
  }));
  // Esfuerzo por minuto típico de cada deporte (mediana de tus actividades con dato)
  const perMin: Record<string, number> = {};
  for (const sport of new Set(rows.map((r) => r.sport))) {
    const v = rows.filter((r) => r.sport === sport && r.effort != null && r.minutes > 5).map((r) => r.effort! / r.minutes).sort((a, b) => a - b);
    if (v.length >= 3) perMin[sport] = v[Math.floor(v.length / 2)];
  }
  return rows.map((r) => {
    const estimated = r.effort == null;
    const load = estimated ? Math.round(r.minutes * (perMin[r.sport] ?? FALLBACK_PER_MIN[r.sport] ?? 0.5)) : r.effort!;
    return { ...r, load, estimated };
  });
}

/** Serie diaria (con ceros en los días sin entrenar) desde la primera actividad hasta `today`. */
export function loadSeries(acts: LoadActivity[], today: string): LoadDay[] {
  if (!acts.length) return [];
  const byDay = new Map<string, number>();
  for (const a of acts) byDay.set(a.date, (byDay.get(a.date) ?? 0) + a.load);
  const out: LoadDay[] = [];
  const kC = 1 - Math.exp(-1 / 42), kA = 1 - Math.exp(-1 / 7);
  let ctl = 0, atl = 0;
  const loads: number[] = [];
  for (let d = acts[0].date, i = 0; d <= today; d = addDays(d, 1), i++) {
    const load = byDay.get(d) ?? 0;
    loads.push(load);
    const tsb = ctl - atl; // la forma de hoy sale de cómo llegaste (valores de ayer)
    ctl += (load - ctl) * kC;
    atl += (load - atl) * kA;
    const acute = loads.slice(-7).reduce((s, x) => s + x, 0);
    const chronic = i >= 27 ? loads.slice(-28).reduce((s, x) => s + x, 0) / 4 : null;
    out.push({ date: d, load, acute, chronic, acwr: chronic ? acute / chronic : null, ctl, atl, tsb });
  }
  return out;
}

export type Zone = { key: "bajo" | "optimo" | "alto" | "riesgo"; label: string; level: "ok" | "warn" | "bad"; text: string };
export function acwrZone(v: number | null): Zone | null {
  if (v == null) return null;
  if (v < 0.8) return { key: "bajo", label: "Carga baja", level: "warn", text: "Estás entrenando menos que tu costumbre: si sigue así, perdés estado físico." };
  if (v <= 1.3) return { key: "optimo", label: "Punto justo", level: "ok", text: "La carga de esta semana va de la mano con lo que tu cuerpo viene bancando." };
  if (v <= 1.5) return { key: "alto", label: "Subida fuerte", level: "warn", text: "Subiste bastante la carga de golpe: cuidá la recuperación y no sumes más esta semana." };
  return { key: "riesgo", label: "Zona de riesgo", level: "bad", text: "Subida muy brusca de carga: el riesgo de lesión es más alto. Conviene aflojar unos días." };
}

export function formZone(tsb: number, ctl: number) {
  const pct = ctl > 0 ? tsb / ctl : 0;
  if (pct > 0.25) return { label: "Muy fresco", level: "warn" as const, text: "Descansado de más: si dura mucho, se pierde estado físico." };
  if (pct > 0.05) return { label: "Fresco", level: "ok" as const, text: "Buen momento para una prueba, un récord o una sesión exigente." };
  if (pct >= -0.1) return { label: "Neutro", level: "ok" as const, text: "Equilibrio entre lo que entrenás y lo que recuperás." };
  if (pct >= -0.3) return { label: "Cargado", level: "ok" as const, text: "Zona de entrenamiento productivo: hay fatiga, pero es la que hace mejorar." };
  return { label: "Muy cargado", level: "bad" as const, text: "Fatiga alta acumulada: priorizá dormir bien y meté días suaves." };
}
