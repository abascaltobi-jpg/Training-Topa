// Hoy: la primera pantalla que ves al entrar.
// Avisos descartables arriba y seis tarjetas en orden: recuperación → qué toca → macros → balance → pasos → peso.
// Cada tarjeta lleva a su sección. Lo de mediano plazo (proyección, progresión, volumen) está en Progreso.
import Link from "next/link";
import { after } from "next/server";
import { Card, PageHeader } from "@/components/ui";
import { Today } from "@/components/Today";
import { createClient } from "@/lib/supabase/server";
import { addDays, fmt, foodDayISO, shortDate, todayISO, toNum } from "@/lib/format";
import { dailyWeights, nutritionContext } from "@/lib/nutrition";
import { syncIfStale } from "@/lib/strava";
import { isLegSport, isStrength, sportLabel } from "@/lib/training";
import { loadRecovery, readiness } from "@/lib/recovery";
import { loadGym } from "@/lib/gym";
import { loadActivities, loadSeries } from "@/lib/load";
import { DAY_KINDS, PHASE_KINDS, exerciseLabel, kindForToday, loadPlan, phaseOn, routineFor, suggest } from "@/lib/plan";
import { effectiveDay, loadEvents, loadOverrides, occurrences } from "@/lib/events";
import { buildAlerts, hourAR } from "@/lib/dashboard";
import { MacroDay } from "@/components/MacroDay";
import { EnergyBalance, Steps, WeightMini } from "@/components/TodayCards";
import { RecoveryLight } from "@/components/RecoveryLight";
import { Alerts } from "@/components/Alerts";
import { RefreshAll } from "@/components/RefreshAll";
import { CheckinForm } from "@/components/CheckinForm";
import { CHECKIN_COLS, CHECKIN_FIELDS, type Checkin } from "@/lib/checkin";

export default async function Home() {
  const supabase = await createClient(); // primero la sesión: esto hace que la página se arme al momento de entrar
  const today = todayISO();
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  after(() => syncIfStale(supabase)); // trae actividades nuevas de Strava si pasó más de media hora, sin frenar la pantalla
  const foodDay = foodDayISO(); // hasta las 4 de la mañana, lo que comés cuenta para el día anterior
  const yDay = addDays(foodDay, -1);
  const [{ data: w }, { data: m }, { data: ym }, { data: gd }, { data: ck }, rec] = await Promise.all([
    supabase.from("weigh_ins").select("measured_on, measured_at, created_at, weight_kg").order("measured_on", { ascending: true }),
    supabase.from("meals").select("meal_type, kcal, protein_g, carbs_g, fat_g").eq("eaten_on", foodDay),
    supabase.from("meals").select("kcal").eq("eaten_on", yDay),
    supabase.from("garmin_daily").select("day, steps, steps_goal, kcal_total").gte("day", addDays(today, -7)).order("day"),
    supabase.from("daily_checkins").select(CHECKIN_COLS).eq("day", today).maybeSingle(),
    loadRecovery(supabase, addDays(today, -40)),
  ]);
  const [plan, gym, loadActs, todayEvents, todayOv] = await Promise.all([loadPlan(supabase), loadGym(supabase), loadActivities(supabase), loadEvents(supabase, today, today), loadOverrides(supabase, today, today)]);
  const nut = await nutritionContext(supabase, today, plan.week);
  const loadNow = loadSeries(loadActs, today).at(-1);

  // Hoy
  // Lo que toca hoy: la semana tipo, salvo que un evento del calendario la reemplace
  const todayEff = effectiveDay(plan.week, occurrences(todayEvents, today, today), today, todayOv);
  const todayPlan = plan.week[weekday] || todayEff.overridden || todayEff.moved ? { weekday, kind: todayEff.kind, routineId: todayEff.routineId, label: todayEff.label } : null;
  const todayRoutine = plan.routines.find((r) => r.id === todayPlan?.routineId);
  const phase = phaseOn(plan.phases, today);
  const doneToday = gym.sessions.filter((s) => s.date === today);
  const cardioToday = loadActs.filter((x) => x.date === today && !isStrength(x.sport));
  const ready = readiness(rec, today);
  const adj = kindForToday(phase?.kind ?? "progresion", ready?.verdict.level);

  // Comida
  const meals = (m ?? []).map((r) => ({ type: r.meal_type as string, kcal: toNum(r.kcal), f: toNum(r.fat_g), c: toNum(r.carbs_g), p: toNum(r.protein_g) }));
  const tot = (k: "kcal" | "f" | "c" | "p") => meals.reduce((s, r) => s + (r[k] ?? 0), 0);
  const eaten = { kcal: tot("kcal"), f: tot("f"), c: tot("c"), p: tot("p") };
  const target = nut.forDate(foodDay, plan.week[new Date(`${foodDay}T12:00:00Z`).getUTCDay()]?.label ?? null);
  const restDay = todayEff.kind === "descanso" && (!!plan.week[weekday] || todayEff.overridden || todayEff.moved);

  // Peso y proyección
  const raw = dailyWeights(w ?? []).map((r) => ({ date: r.measured_on as string, value: toNum(r.weight_kg)! }));
  // Garmin: pasos y gasto del día
  const g = new Map((gd ?? []).map((r) => [r.day as string, r]));
  const stepDays = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((d) => ({ date: d, steps: g.get(d)?.steps ?? null }));
  const stepGoal = [...(gd ?? [])].reverse().find((r) => r.steps_goal)?.steps_goal ?? 8000;
  const yIntake = (ym ?? []).reduce((s, r) => s + (toNum(r.kcal) ?? 0), 0);
  const yBurn = g.get(yDay)?.kcal_total ?? null;
  const checkin = (ck ?? null) as Checkin | null;

  const alerts = buildAlerts({
    today, sessions: gym.sessions, cat: gym.catalog, lastWeighIn: raw.at(-1)?.date ?? null,
    protein: eaten.p, proteinTarget: target?.p ?? null, lastNight: rec.at(-1), hour: hourAR(),
    legSportDates: loadActs.filter((x) => isLegSport(x.sport)).map((x) => x.date), acwr: loadNow?.acwr ?? null, restDay,
  });

  return (
    <>
      <PageHeader title="Hoy" subtitle={<Today />} action={<RefreshAll />} />
      <Alerts alerts={alerts} />

      <div className="mb-6 grid gap-3 lg:grid-cols-2">
        <Card title="Recuperación" href="/cuerpo/recuperacion">
          <RecoveryLight ready={ready} restDay={restDay} />
        </Card>
        <Card title="Qué toca hoy" href="/calendario" hrefLabel="Calendario">
          <div>
            {!todayPlan ? (
              <p className="text-sm text-muted">No hay nada planificado para hoy. Armá tu semana tipo en <Link href="/calendario" className="text-accent hover:underline">Calendario</Link>.</p>
            ) : (
              <>
                <p className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-xs uppercase tracking-wide text-muted">Te toca</span>
                  <span className="text-lg font-medium">
                    {todayRoutine ? <Link href={`/entrenamientos/rutinas/${todayRoutine.id}`} className="hover:text-accent">{todayRoutine.name}</Link> : DAY_KINDS[todayPlan.kind]}
                  </span>
                  {todayPlan.label && <span className="text-sm text-muted">{todayPlan.label}</span>}
                  {todayEff.overridden && <span className="rounded-full bg-foreground/5 px-2 py-0.5 text-xs text-muted">evento</span>}
                  {todayEff.moved && <span className="rounded-full bg-foreground/5 px-2 py-0.5 text-xs text-muted">reacomodado{todayEff.movedFrom ? ` (era del ${shortDate(todayEff.movedFrom).slice(0, -3)})` : ""}</span>}
                </p>
                {todayEff.events.filter((e) => !e.replacesPlan).map((e) => (
                  <p key={e.id} className="text-sm">+ {e.time ? `${e.time} · ` : ""}{e.title}</p>
                ))}
                {phase && <p className="text-xs text-muted">{/^fase/i.test(phase.name) ? "" : "Fase: "}{phase.name} ({PHASE_KINDS[phase.kind].label.toLowerCase()})</p>}
                {doneToday.length > 0 && (
                  <p className="mt-2 text-sm text-good">
                    ✓ Ya entrenaste hoy: {doneToday.map((s) => routineFor(s, plan.routines)?.routine.name ?? s.name).join(", ")}
                  </p>
                )}
                {cardioToday.length > 0 && (
                  <p className="mt-2 text-sm text-good">
                    ✓ Cardio de hoy: {cardioToday.map((x) => `${sportLabel(x.sport)}${x.km >= 1 ? ` ${fmt(x.km, 1)} km` : ` ${Math.round(x.minutes)} min`}`).join(", ")}
                  </p>
                )}
                {adj.note && todayPlan.kind === "gym" && doneToday.length === 0 && (
                  <p className="mt-2 text-sm text-warn"><span aria-hidden>▼ </span>{adj.note}</p>
                )}
                {todayRoutine && todayRoutine.exercises.length > 0 && doneToday.length === 0 && (
                  <ul className="mt-3 space-y-1 text-sm">
                    {todayRoutine.exercises.map((e) => (
                      <li key={e.id} className="flex justify-between gap-3">
                        <span className="truncate">{exerciseLabel(e, gym.catalog)}</span>
                        <span className="shrink-0 tabular-nums text-accent">{suggest(e, gym.sessions, gym.catalog, adj.kind, today).target}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
        </Card>
        <Card title={foodDay === today ? "Macros de hoy" : "Macros de anoche (cuenta para ayer)"} href="/alimentacion" hrefLabel="Comidas">
          <MacroDay eaten={eaten} target={target} meals={meals}
            label={`${target.kind === "descanso" ? "Día de descanso" : "Día de entreno"} · ${fmt(target.kcal, 0)} kcal`} />
        </Card>
        <Card title={foodDay === today ? "Balance del día" : "Balance de ayer"} href="/alimentacion" hrefLabel="Comidas">
          <EnergyBalance intake={eaten.kcal} burn={g.get(foodDay)?.kcal_total ?? null} partial={foodDay === today}
            yesterday={yIntake > 0 && yBurn != null ? { intake: yIntake, burn: yBurn } : null} />
        </Card>
        <Card title="Pasos" href="/cuerpo/actividad">
          <Steps days={stepDays} goal={stepGoal} />
        </Card>
        <Card title="Peso" href="/cuerpo">
          <WeightMini raw={raw} />
        </Card>
      </div>

      <Card title="Check-in de hoy · ¿cómo estás?" href="/cuerpo/recuperacion" hrefLabel="Historial" className="mb-6">
        {checkin ? (
          <details>
            <summary className="cursor-pointer list-none text-sm">
              <span className="text-good">✓ Hecho:</span>{" "}
              {CHECKIN_FIELDS.filter((f) => checkin[f.key] != null).map((f) => `${f.label.split(" (")[0].toLowerCase()} ${checkin[f.key]}`).join(" · ")}
              <span className="ml-2 text-xs text-accent">Editar</span>
            </summary>
            <div className="mt-3"><CheckinForm day={today} current={checkin} /></div>
          </details>
        ) : (
          <CheckinForm day={today} current={null} />
        )}
      </Card>
    </>
  );
}
