// Calendario: la semana con lo planificado contra lo que hiciste, y el editor de la semana tipo.
import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { addDays, fmt, shortDate, todayISO, toNum } from "@/lib/format";
import { loadGym } from "@/lib/gym";
import { DAY_KINDS, PHASE_KINDS, loadPlan, phaseOn, routineFor, weekdayOf, type DayKind } from "@/lib/plan";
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
  const asked = typeof sp.semana === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.semana) ? sp.semana : today;
  const monday = weekStart(asked);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));

  const [plan, { sessions }, { data: acts }] = await Promise.all([
    loadPlan(supabase), loadGym(supabase),
    supabase.from("activities").select("id, name, sport_type, start_date_local, distance_m, moving_time_s")
      .gte("start_date_local", monday).lt("start_date_local", addDays(monday, 7)).order("start_date_local"),
  ]);
  const gymStrava = new Set(sessions.map((s) => s.stravaId).filter(Boolean));
  const routineName = (id: string | null) => plan.routines.find((r) => r.id === id)?.name;

  const cells = days.map((date) => {
    const p = plan.week[weekdayOf(date)];
    const gym = sessions.filter((s) => s.date === date).map((s) => ({ s, r: routineFor(s, plan.routines) }));
    const other = (acts ?? []).filter((a) => String(a.start_date_local).slice(0, 10) === date && !gymStrava.has(a.id));
    const kind: DayKind = p?.kind ?? "descanso";
    const did = kind === "gym" ? gym.length > 0
      : kind === "cardio" ? other.some((a) => CARDIO(a.sport_type))
      : gym.length + other.length > 0;
    // Estado del día: solo para días que ya pasaron (o hoy, si ya está hecho)
    const status = kind === "descanso" ? null
      : did ? "hecho" : date < today ? "no" : date === today ? "hoy" : null;
    return { date, plan: p, kind, gym, other, status, phase: phaseOn(plan.phases, date) };
  });
  const gymPlanned = cells.filter((c) => c.kind === "gym" && (c.date < today || (c.date === today && c.status === "hecho")));
  const gymDone = gymPlanned.filter((c) => c.status === "hecho");
  const isThisWeek = monday === weekStart(today);

  return (
    <>
      <PageHeader title="Calendario" subtitle="Qué te toca cada día y qué hiciste" />
      <PhaseBanner phases={plan.phases} today={today} className="mb-6" />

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

      <div className="mb-6 grid gap-2 md:grid-cols-7">
        {cells.map((c) => {
          const isToday = c.date === today;
          const planText = c.plan?.label || (c.kind === "gym" ? routineName(c.plan?.routineId ?? null) : null) || DAY_KINDS[c.kind];
          return (
            <div key={c.date} className={`rounded-xl border bg-panel p-3 text-sm ${isToday ? "border-accent/70" : "border-line"}`}>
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
              <p className="mt-2 text-xs text-muted">Plan</p>
              <p>
                {c.kind === "gym" && c.plan?.routineId
                  ? <Link href={`/entrenamientos/rutinas/${c.plan.routineId}`} className="hover:text-accent">{planText}</Link>
                  : planText}
              </p>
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
                <p className={`mt-2 text-xs ${c.status === "hecho" ? "text-accent" : c.status === "no" ? "text-red-400" : "text-muted"}`}>
                  {c.status === "hecho" ? "✓ Cumplido" : c.status === "no" ? "✗ No se hizo" : "○ Pendiente"}
                </p>
              )}
            </div>
          );
        })}
      </div>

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
