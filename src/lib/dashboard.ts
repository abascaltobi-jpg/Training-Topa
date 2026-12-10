// Cálculos del panel: avisos inteligentes y series de progresión por ejercicio.
import { addDays, fmt } from "./format";
import { daysBetween } from "./plan";
import { e1rmAny, exerciseHistory, type Catalog, type GymSession } from "./gym";
import type { Day } from "./recovery";
import type { Alert } from "@/components/Alerts";
import type { ExSeries } from "@/components/ExerciseProgress";

const TZ = "America/Argentina/Buenos_Aires";
export const hourAR = () => Number(new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }).format(new Date()));

const LEGS = ["Quadriceps", "Hamstrings"];

export function buildAlerts(o: {
  today: string; sessions: GymSession[]; cat: Catalog; lastWeighIn: string | null;
  protein: number; proteinTarget: number | null; lastNight: Day | undefined; hour: number;
  /** Fechas de deportes que cuentan como pierna (fútbol, etc.) */
  legSportDates?: string[];
  /** ACWR de hoy, para avisar si la carga aguda se dispara */
  acwr?: number | null;
  restDay?: boolean;
}): Alert[] {
  const out: Alert[] = [];
  // 1) Pierna: última sesión con un ejercicio de pierna como músculo principal
  const lastGymLeg = [...o.sessions].sort((a, b) => b.date.localeCompare(a.date))
    .find((s) => s.sets.some((x) => !x.warmup && LEGS.includes(o.cat.muscles(x.exercise, x.category)[0])))?.date;
  const lastLeg = [lastGymLeg, ...(o.legSportDates ?? [])].filter((d): d is string => !!d && d <= o.today).sort().at(-1);
  const legDays = lastLeg ? daysBetween(lastLeg, o.today) : null;
  if (legDays === null || legDays >= 7) {
    out.push({ id: `pierna-${lastLeg ?? "nunca"}`, level: "warn",
      text: legDays === null ? "No hay ninguna sesión de pierna registrada." : `Hace ${legDays} días que no entrenás pierna.`,
      href: "/calendario", link: "Ver semana" });
  }
  // 1b) Carga aguda disparada
  if (o.acwr != null && o.acwr > 1.3) {
    out.push({ id: `acwr-${o.today}-${o.acwr > 1.5 ? "r" : "a"}`, level: o.acwr > 1.5 ? "bad" : "warn",
      text: o.acwr > 1.5
        ? `Carga de la semana muy por encima de tu costumbre (ACWR ${fmt(o.acwr, 2)}): riesgo de lesión más alto, conviene aflojar unos días.`
        : `La carga de la semana se está disparando (ACWR ${fmt(o.acwr, 2)}): no sumes más por ahora.`,
      href: "/entrenamientos/carga", link: "Ver carga" });
  }
  // 2) Sueño de anoche
  if (o.lastNight && o.lastNight.date >= addDays(o.today, -1) && o.lastNight.sleepS !== null && o.lastNight.sleepS < 6 * 3600) {
    const h = o.lastNight.sleepS / 3600;
    out.push({ id: `sueno-${o.lastNight.date}`, level: "bad",
      text: `Dormiste ${Math.floor(h)} h ${String(Math.round((h % 1) * 60)).padStart(2, "0")} min: ${o.restDay ? "aprovechá el descanso de hoy para recuperar." : "cuidá la intensidad hoy."}`,
      href: "/cuerpo/recuperacion", link: "Ver recuperación" });
  }
  // 3) Pesaje
  const wDays = o.lastWeighIn ? daysBetween(o.lastWeighIn, o.today) : null;
  if (wDays === null || wDays >= 3) {
    out.push({ id: `peso-${o.lastWeighIn ?? "nunca"}`, level: "info",
      text: wDays === null ? "Todavía no registraste ningún pesaje." : `Hace ${wDays} días que no registrás peso.`,
      href: "/cuerpo", link: "Cargar pesaje" });
  }
  // 4) Proteína (desde la tarde, para no avisar a la mañana)
  if (o.proteinTarget && o.hour >= 16 && o.protein < o.proteinTarget * 0.9) {
    out.push({ id: `prot-${o.today}`, level: "warn",
      text: `Proteína del día por debajo del objetivo: llevás ${fmt(o.protein, 0)} de ${fmt(o.proteinTarget, 0)} g (te faltan ${fmt(o.proteinTarget - o.protein, 0)} g).`,
      href: "/alimentacion", link: "Ver comidas" });
  }
  return out;
}

/** Ejercicios con peso hechos en 2 o más días, con el 1RM estimado de cada día y la mejor serie. */
export function progressionSeries(sessions: GymSession[], cat: Catalog, max = 15): ExSeries[] {
  const names = new Set(sessions.filter((s) => s.reviewed).flatMap((s) => s.sets.map((x) => x.exercise)));
  const out: (ExSeries & { last: string })[] = [];
  for (const name of names) {
    if (cat.repsOnly(name)) continue;
    const points = exerciseHistory(sessions, name).flatMap((h) => {
      // Mejor serie de 12 repeticiones o menos; si todas pasan de 12, se usa igual pero marcada "aprox".
      const cands = h.sets.flatMap((x) => { const e = e1rmAny(x.weight, x.reps); return e ? [{ ...e, w: x.weight!, r: x.reps! }] : []; });
      const pool = cands.some((c) => !c.approx) ? cands.filter((c) => !c.approx) : cands;
      const best = pool.reduce<(typeof pool)[number] | null>((a, c) => (!a || c.value > a.value ? c : a), null);
      return best ? [{ date: h.date, e1rm: Math.round(best.value * 10) / 10, approx: best.approx, best: `${fmt(best.w, best.w % 1 ? 1 : 0)} kg × ${best.r}` }] : [];
    });
    if (points.length >= 2) out.push({ name, label: cat.label(name), points, last: points.at(-1)!.date });
  }
  return out.sort((a, b) => b.last.localeCompare(a.last) || b.points.length - a.points.length).slice(0, max)
    .map(({ last: _last, ...s }) => s);
}
