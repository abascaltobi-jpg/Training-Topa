// Eventos puntuales del calendario (carrera, fútbol, etc.) y el "día efectivo":
// lo que toca un día = la semana tipo, salvo que un evento la reemplace.
import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays } from "./format";
import { DAY_KINDS, weekdayOf, type DayKind, type PlanDay } from "./plan";

export type EventKind = "carrera" | "deporte" | "gym" | "cardio" | "descanso" | "otro";
export const EVENT_KINDS: Record<EventKind, { label: string; day: DayKind; dot: string }> = {
  carrera: { label: "Carrera", day: "cardio", dot: "bg-rose-500" },
  deporte: { label: "Deporte (fútbol, etc.)", day: "otro", dot: "bg-amber-500" },
  gym: { label: "Gimnasio", day: "gym", dot: "bg-accent" },
  cardio: { label: "Cardio", day: "cardio", dot: "bg-sky-500" },
  descanso: { label: "Descanso", day: "descanso", dot: "bg-slate-400" },
  otro: { label: "Otro", day: "otro", dot: "bg-violet-500" },
};

export type CalEvent = {
  id: string; date: string; title: string; kind: EventKind; time: string | null;
  repeatWeekly: boolean; repeatUntil: string | null; skipDates: string[];
  replacesPlan: boolean; routineId: string | null; notes: string | null;
};
/** Una aparición de un evento en un día concreto (los que se repiten aparecen muchas veces). */
export type Occurrence = CalEvent & { on: string };

type Row = {
  id: string; event_date: string; title: string; kind: EventKind; start_time: string | null;
  repeat_weekly: boolean; repeat_until: string | null; skip_dates: string[] | null;
  replaces_plan: boolean; routine_id: string | null; notes: string | null;
};
const toEvent = (r: Row): CalEvent => ({
  id: r.id, date: r.event_date, title: r.title, kind: r.kind, time: r.start_time?.slice(0, 5) ?? null,
  repeatWeekly: r.repeat_weekly, repeatUntil: r.repeat_until, skipDates: r.skip_dates ?? [],
  replacesPlan: r.replaces_plan, routineId: r.routine_id, notes: r.notes,
});

/** Eventos que pueden aparecer entre from y to (incluye los que se repiten y empezaron antes). */
export async function loadEvents(sb: SupabaseClient, from: string, to: string): Promise<CalEvent[]> {
  const { data } = await sb.from("calendar_events")
    .select("id, event_date, title, kind, start_time, repeat_weekly, repeat_until, skip_dates, replaces_plan, routine_id, notes")
    .lte("event_date", to).order("event_date").order("start_time", { nullsFirst: true });
  return ((data ?? []) as Row[]).map(toEvent)
    .filter((e) => (e.repeatWeekly ? (e.repeatUntil ?? "9999-12-31") >= from : e.date >= from));
}

/** Todas las apariciones de los eventos entre from y to, ordenadas por día y hora. */
export function occurrences(events: CalEvent[], from: string, to: string): Occurrence[] {
  const out: Occurrence[] = [];
  for (const e of events) {
    if (!e.repeatWeekly) {
      if (e.date >= from && e.date <= to) out.push({ ...e, on: e.date });
      continue;
    }
    const end = e.repeatUntil && e.repeatUntil < to ? e.repeatUntil : to;
    let d = e.date;
    if (d < from) d = addDays(d, Math.ceil((Date.parse(from) - Date.parse(d)) / 86400000 / 7) * 7);
    for (; d <= end; d = addDays(d, 7)) if (!e.skipDates.includes(d)) out.push({ ...e, on: d });
  }
  return out.sort((a, b) => a.on.localeCompare(b.on) || (a.time ?? "").localeCompare(b.time ?? ""));
}

export type EffectiveDay = { kind: DayKind; label: string | null; routineId: string | null; events: Occurrence[]; overridden: boolean };

/** Lo que toca un día: la semana tipo, o el primer evento que la reemplaza. */
export function effectiveDay(week: (PlanDay | null)[], occ: Occurrence[], date: string): EffectiveDay {
  const events = occ.filter((o) => o.on === date);
  const over = events.find((e) => e.replacesPlan);
  if (over) {
    return { kind: EVENT_KINDS[over.kind].day, label: over.title, routineId: over.kind === "gym" ? over.routineId : null, events, overridden: true };
  }
  const p = week[weekdayOf(date)];
  return { kind: p?.kind ?? "descanso", label: p?.label ?? null, routineId: p?.routineId ?? null, events, overridden: false };
}

/** Texto corto de lo que toca (para el calendario y Claude). */
export function dayText(d: EffectiveDay, routineName: (id: string | null) => string | undefined) {
  return d.label || (d.kind === "gym" ? routineName(d.routineId) : null) || DAY_KINDS[d.kind];
}
