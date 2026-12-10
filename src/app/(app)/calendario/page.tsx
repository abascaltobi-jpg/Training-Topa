// Calendario: vista semanal o mensual con lo planificado (semana tipo + eventos puntuales) contra lo que hiciste,
// eventos (carrera, fútbol, etc.) y el editor de la semana tipo.
import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { addDays, fmt, shortDate, todayISO, toNum } from "@/lib/format";
import { loadGym } from "@/lib/gym";
import { PHASE_KINDS, loadPlan, phaseOn, routineFor, weekdayOf } from "@/lib/plan";
import { DAY_KINDS } from "@/lib/plan";
import { dayText, effectiveDay, loadEvents, loadOverrides, occurrences } from "@/lib/events";
import { EventForm, EventList, MonthCalendar, MoveCell, MoveHandle, MoveProvider, ResetDay, type DayCell } from "@/components/CalendarBits";
import { fmtDuration, isRide, isRun, sportLabel, weekStart } from "@/lib/training";
import { WEEKDAYS } from "@/lib/types";
import { saveWeekPlan } from "../actions";
import { ActionForm, Field, SelectField } from "@/components/forms";
import { PHASE_COLOR, PhaseBanner } from "@/components/PlanBits";
import { Card, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Calendario" };

const SHORT = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const CARDIO = (s: string | null) => isRun(s) || isRide(s) || s === "Walk" || s === "Hike" || s === "Swim" || s === "Surfing";

export default async function CalendarioPage(props: PageProps<"/calendario">) {
  const sp = await props.searchParams;
  const supabase = await createClient();
  const today = todayISO();
  const month = sp.vista === "mes";
  const asked = typeof sp.semana === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.semana) ? sp.semana : today;
  const monday = weekStart(asked);
  // Mes: ?mes=AAAA-MM. La grilla arranca el lunes de la semana del día 1 y termina el domingo de la última semana.
  const ym = typeof sp.mes === "string" && /^\d{4}-\d{2}$/.test(sp.mes) ? sp.mes : today.slice(0, 7);
  const monthFirst = `${ym}-01`;
  const monthLast = addDays(`${shiftMonth(ym, 1)}-01`, -1);
  const gridStart = weekStart(monthFirst), gridEnd = addDays(weekStart(monthLast), 6);
  const days = month
    ? Array.from({ length: (Date.parse(gridEnd) - Date.parse(gridStart)) / 86400000 + 1 }, (_, i) => addDays(gridStart, i))
    : Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const from = days[0], to = days.at(-1)!;

  const [plan, { sessions }, { data: acts }, events, overrides] = await Promise.all([
    loadPlan(supabase), loadGym(supabase),
    supabase.from("activities").select("id, name, sport_type, start_date_local, distance_m, moving_time_s")
      .gte("start_date_local", from).lt("start_date_local", addDays(to, 1)).order("start_date_local"),
    loadEvents(supabase, from, to), loadOverrides(supabase, from, to),
  ]);
  const occ = occurrences(events, from, to);
  const gymStrava = new Set(sessions.map((s) => s.stravaId).filter(Boolean));
  const routineName = (id: string | null) => plan.routines.find((r) => r.id === id)?.name;

  const cells = days.map((date) => {
    const eff = effectiveDay(plan.week, occ, date, overrides);
    const p = { kind: eff.kind, label: eff.label, routineId: eff.routineId };
    const gym = sessions.filter((s) => s.date === date).map((s) => ({ s, r: routineFor(s, plan.routines) }));
    const other = (acts ?? []).filter((a) => String(a.start_date_local).slice(0, 10) === date && !gymStrava.has(a.id));
    const kind = eff.kind;
    const did = kind === "gym" ? gym.length > 0
      : kind === "cardio" ? other.some((a) => CARDIO(a.sport_type))
      : gym.length + other.length > 0;
    // Estado del día: solo para días que ya pasaron (o hoy, si ya está hecho)
    const status = kind === "descanso" ? null
      : did ? "hecho" : date < today ? "no" : date === today ? "hoy" : null;
    return { date, plan: p, eff, kind, gym, other, status, phase: phaseOn(plan.phases, date) };
  });
  const evView = (c: (typeof cells)[number]) => c.eff.events.map((e) => ({
    id: e.id, title: e.title, kind: e.kind, time: e.time, repeat: e.repeatWeekly, replaces: e.replacesPlan, notes: e.notes,
  }));
  const routinesLite = plan.routines.map((r) => ({ id: r.id, name: r.name }));
  const monthCells: DayCell[] = month ? cells.map((c) => ({
    date: c.date, inMonth: c.date >= monthFirst && c.date <= monthLast,
    phaseDot: c.phase ? PHASE_COLOR[c.phase.kind] : null,
    phaseLabel: c.phase ? `${c.phase.name} (${PHASE_KINDS[c.phase.kind].label.toLowerCase()})` : null,
    planText: dayText(c.eff, routineName), planHref: c.kind === "gym" && c.plan.routineId ? `/entrenamientos/rutinas/${c.plan.routineId}` : undefined,
    rest: c.kind === "descanso", overridden: c.eff.overridden, moved: c.eff.moved, movedFrom: c.eff.movedFrom, events: evView(c),
    done: [
      ...c.gym.map(({ s, r }) => ({ text: r ? r.routine.name : "Gimnasio", detail: `${s.sets.length} series`, href: `/entrenamientos/gimnasio/${s.id}` })),
      ...c.other.map((a) => ({ text: sportLabel(a.sport_type), detail: toNum(a.distance_m) ? `${fmt((toNum(a.distance_m) ?? 0) / 1000)} km` : fmtDuration(a.moving_time_s) })),
    ],
    status: c.status as DayCell["status"],
  })) : [];
  const monthTitle = new Date(`${monthFirst}T12:00:00Z`).toLocaleDateString("es-AR", { month: "long", year: "numeric", timeZone: "UTC" });
  const gymPlanned = cells.filter((c) => c.kind === "gym" && (c.date < today || (c.date === today && c.status === "hecho")));
  const gymDone = gymPlanned.filter((c) => c.status === "hecho");
  const isThisWeek = monday === weekStart(today);

  return (
    <>
      <PageHeader title="Calendario" subtitle="Qué te toca cada día y qué hiciste" />
      <PhaseBanner phases={plan.phases} today={today} className="mb-6" />

      <div className="mb-4 inline-flex rounded-lg border border-line p-0.5 text-sm" role="tablist">
        <Link href="/calendario" role="tab" aria-selected={!month} className={`rounded-md px-3 py-1 ${!month ? "bg-foreground/10 font-medium" : "text-muted hover:text-foreground"}`}>Semana</Link>
        <Link href="/calendario?vista=mes" role="tab" aria-selected={month} className={`rounded-md px-3 py-1 ${month ? "bg-foreground/10 font-medium" : "text-muted hover:text-foreground"}`}>Mes</Link>
      </div>

      {month ? (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-medium">{monthTitle.charAt(0).toUpperCase() + monthTitle.slice(1)}</h2>
            <nav className="flex gap-1 text-sm">
              <Link href={`/calendario?vista=mes&mes=${shiftMonth(ym, -1)}`} className="btn-ghost">← Anterior</Link>
              {ym !== today.slice(0, 7) && <Link href="/calendario?vista=mes" className="btn-ghost">Este mes</Link>}
              <Link href={`/calendario?vista=mes&mes=${shiftMonth(ym, 1)}`} className="btn-ghost">Siguiente →</Link>
            </nav>
          </div>
          <MonthCalendar key={ym} cells={monthCells} today={today} routines={routinesLite} />
          <div className="mb-6" />
        </>
      ) : (
      <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-medium">Semana del {shortDate(monday)} al {shortDate(addDays(monday, 6))}</h2>
        <nav className="flex gap-1 text-sm">
          <Link href={`/calendario?semana=${addDays(monday, -7)}`} className="btn-ghost">← Anterior</Link>
          {!isThisWeek && <Link href="/calendario" className="btn-ghost">Esta semana</Link>}
          <Link href={`/calendario?semana=${addDays(monday, 7)}`} className="btn-ghost">Siguiente →</Link>
        </nav>
      </div>
      {gymPlanned.length > 0 && (
        <p className="mb-3 text-sm text-muted">
          Gimnasio: hiciste <b className="text-foreground">{gymDone.length} de {gymPlanned.length}</b> sesiones planificadas{isThisWeek ? " hasta hoy" : ""}.
        </p>
      )}

      <MoveProvider>
      <div id="cal-grid" className="mb-6 grid scroll-mt-20 gap-2 md:grid-cols-7">
        {cells.map((c) => {
          const isToday = c.date === today;
          const planText = dayText(c.eff, routineName);
          return (
            <MoveCell key={c.date} date={c.date} className={`rounded-xl border bg-panel p-3 text-sm ${isToday ? "border-accent/70" : "border-line"}`}>
              <div className="flex items-baseline justify-between">
                <span className={isToday ? "font-semibold text-accent" : "font-medium"}>{SHORT[weekdayOf(c.date)]} {shortDate(c.date).slice(0, -3)}</span>
                {isToday && <span className="text-xs text-accent">hoy</span>}
              </div>
              {c.phase && (
                <p className="mt-1 flex items-center gap-1.5 text-xs text-muted">
                  <span className={`inline-block h-2 w-2 rounded-full ${PHASE_COLOR[c.phase.kind]}`} aria-hidden />
                  {PHASE_KINDS[c.phase.kind].label}
                </p>
              )}
              <p className="mt-2 flex items-center justify-between text-xs text-muted">Plan{c.eff.overridden ? " (evento)" : ""}<MoveHandle date={c.date} compact /></p>
              <p>
                {c.eff.moved && <span className="text-accent" title="Reacomodado">↔ </span>}
                {c.kind === "gym" && c.plan?.routineId
                  ? <Link href={`/entrenamientos/rutinas/${c.plan.routineId}`} className="hover:text-accent">{planText}</Link>
                  : planText}
              </p>
              {c.eff.events.length > 0 && (
                <div className="mt-2 border-t border-line pt-2"><EventList date={c.date} events={evView(c)} /></div>
              )}
              {(c.gym.length > 0 || c.other.length > 0) && (
                <>
                  <p className="mt-2 text-xs text-muted">Hecho</p>
                  <ul className="space-y-0.5">
                    {c.gym.map(({ s, r }) => (
                      <li key={s.id}>
                        <Link href={`/entrenamientos/gimnasio/${s.id}`} className="hover:text-accent">
                          {r ? r.routine.name : "Gimnasio"}
                        </Link>
                        <span className="text-xs text-muted"> · {s.sets.length} series</span>
                      </li>
                    ))}
                    {c.other.map((a) => (
                      <li key={a.id}>
                        {sportLabel(a.sport_type)}
                        <span className="text-xs text-muted"> · {toNum(a.distance_m) ? `${fmt((toNum(a.distance_m) ?? 0) / 1000)} km` : fmtDuration(a.moving_time_s)}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {c.status && (
                <p className={`mt-2 text-xs ${c.status === "hecho" ? "text-accent" : c.status === "no" ? "text-bad" : "text-muted"}`}>
                  {c.status === "hecho" ? "✓ Cumplido" : c.status === "no" ? "✗ No se hizo" : "○ Pendiente"}
                </p>
              )}
              {c.eff.moved && <div className="mt-2"><ResetDay date={c.date} from={c.eff.movedFrom} /></div>}
            </MoveCell>
          );
        })}
      </div>
      <p className="-mt-4 mb-6 text-xs text-muted">Para reacomodar: arrastrá un día sobre otro, o tocá ↔ y después el día destino. Se intercambian.</p>
      </MoveProvider>

      <Card title="Agregar evento" className="mb-6">
        <p className="mb-4 text-sm text-muted">Para algo puntual o que no está en la semana tipo: una carrera, fútbol los domingos, un día libre. Si marca &quot;reemplaza&quot;, ese día manda el evento (también para el objetivo de comida).</p>
        <EventForm date={today} routines={routinesLite} />
      </Card>
      </>
      )}

      <Card title="Semana tipo">
        <p className="mb-4 text-sm text-muted">Qué toca cada día de la semana. Es la base del calendario y de la tarjeta “Entrenamiento de hoy” del panel.</p>
        <ActionForm action={saveWeekPlan} resetOnSuccess={false}>
          <div className="space-y-3">
            {WEEKDAYS.map(({ weekday, label }) => {
              const d = plan.week[weekday];
              return (
                <div key={weekday} className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[6rem_9rem_12rem_1fr]">
                  <span className="col-span-2 text-sm font-medium sm:col-span-1 sm:pb-2">{label}</span>
                  <SelectField name={`kind_${weekday}`} label="Tipo" defaultValue={d?.kind ?? "descanso"}
                    options={Object.entries(DAY_KINDS).map(([value, label]) => ({ value, label }))} />
                  <SelectField name={`routine_${weekday}`} label="Rutina (si es gimnasio)" defaultValue={d?.routineId ?? ""}
                    options={[{ value: "", label: "—" }, ...plan.routines.map((r) => ({ value: r.id, label: r.name }))]} />
                  <Field name={`label_${weekday}`} label="Detalle" type="text" className="col-span-2 sm:col-span-1"
                    defaultValue={d?.label ?? ""} placeholder="Ej. Run suave Z2, 30–40 min" />
                </div>
              );
            })}
          </div>
        </ActionForm>
      </Card>
    </>
  );
}

/** Suma meses a "AAAA-MM". */
function shiftMonth(ym: string, n: number) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
