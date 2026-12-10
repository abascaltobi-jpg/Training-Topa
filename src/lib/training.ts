// Utilidades de entrenamiento: deportes, ritmos, duraciones y semanas.
import { addDays } from "./format";

const SPORTS: Record<string, string> = {
  Run: "Carrera", TrailRun: "Trail", VirtualRun: "Cinta / virtual", Walk: "Caminata", Hike: "Trekking",
  Ride: "Ciclismo", VirtualRide: "Rodillo", GravelRide: "Gravel", MountainBikeRide: "MTB", EBikeRide: "E-bike",
  Swim: "Natación", WeightTraining: "Fuerza", Workout: "Entrenamiento", Crossfit: "Crossfit", Yoga: "Yoga",
  Pilates: "Pilates", Elliptical: "Elíptico", Rowing: "Remo", VirtualRow: "Remo indoor", StairStepper: "Escaladora",
  HighIntensityIntervalTraining: "HIIT", Soccer: "Fútbol", Tennis: "Tenis", Padel: "Pádel",
};
export const sportLabel = (s: string | null) => (s ? SPORTS[s] ?? s : "—");
/** Deportes que trabajan las piernas aunque no sean gimnasio (fútbol, tenis, pádel…): cuentan como estímulo de pierna. */
export const LEG_SPORTS = ["Soccer", "Futsal", "Tennis", "Padel", "Squash", "Racquetball", "Badminton", "Pickleball", "Basketball", "Volleyball", "Handball"];
export const isLegSport = (s: string | null) => !!s && LEG_SPORTS.includes(s);
/** Sesiones de fuerza que Strava también registra: van en Fuerza (detalle de Garmin), nunca en Cardio. */
export const STRENGTH_SPORTS = ["WeightTraining", "Crossfit"];
export const isStrength = (s: string | null) => !!s && STRENGTH_SPORTS.includes(s);
export const isRun = (s: string | null) => s === "Run" || s === "TrailRun" || s === "VirtualRun";
export const isRide = (s: string | null) => !!s && /Ride$/.test(s);

/** Workout type de Strava en carrera: 1 competencia, 2 fondo largo, 3 entrenamiento. */
export const runKind = (w: number | null) => (w === 1 ? "Competencia" : w === 2 ? "Fondo largo" : w === 3 ? "Entrenamiento" : null);

/** 3725 → "1 h 02 min"; 1500 → "25 min" */
export function fmtDuration(sec: number | null | undefined) {
  if (!sec) return "—";
  const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
  return h ? `${h} h ${String(m).padStart(2, "0")} min` : `${m} min`;
}

/** Ritmo en min/km a partir de m/s: 3.33 → "5:00" */
export function fmtPace(mps: number | null | undefined) {
  if (!mps) return "—";
  const s = Math.round(1000 / mps);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Lunes de la semana de una fecha AAAA-MM-DD. */
export function weekStart(iso: string) {
  const dow = new Date(`${iso}T12:00:00Z`).getUTCDay(); // 0 = domingo
  return addDays(iso, -((dow + 6) % 7));
}
