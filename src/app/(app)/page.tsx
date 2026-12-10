// Panel principal: la primera pantalla que ves al entrar.
// Orden pensado para el celular: avisos → hoy (semáforo + qué toca) → macros → peso → volumen → progresión → proyección.
import Link from "next/link";
import { after } from "next/server";
import { NAV_ITEMS } from "@/lib/nav";
import { Icon } from "@/components/Icon";
import { Card, PageHeader, Stat } from "@/components/ui";
import { Today } from "@/components/Today";
import { createClient } from "@/lib/supabase/server";
import { addDays, fmt, foodDayISO, shortDate, todayISO, toNum } from "@/lib/format";
import { dailyWeights, nutritionContext } from "@/lib/nutrition";
import { syncIfStale } from "@/lib/strava";
import { fmtDuration, isLegSport, isRun, isStrength, sportLabel, weekStart } from "@/lib/training";
import { loadRecovery, readiness } from "@/lib/recovery";
import { loadGym } from "@/lib/gym";
import { acwrZone, loadActivities, loadSeries } from "@/lib/load";
import { LEVEL_UI } from "@/components/RecoveryLight";
import { DAY_KINDS, PHASE_KINDS, daysBetween, exerciseLabel, kindForToday, loadPlan, phaseOn, routineFor, suggest } from "@/lib/plan";
import { muscleWeeks } from "@/lib/muscleWeek";
import { effectiveDay, loadEvents, loadOverrides, occurrences } from "@/lib/events";
import { projectWeight } from "@/lib/projection";
import { buildAlerts, hourAR, progressionSeries } from "@/lib/dashboard";
import { MacroDay } from "@/components/MacroDay";
import { WeightTrend } from "@/components/WeightTrend";
import { MuscleVolume } from "@/components/MuscleVolume";
import { RecoveryLight } from "@/components/RecoveryLight";
import { ExerciseProgress } from "@/components/ExerciseProgress";
import { WeightProjection } from "@/components/WeightProjection";
import { Alerts } from "@/components/Alerts";
import { RefreshAll } from "@/components/RefreshAll";

export default async function Home() {
  const supabase = await createClient(); // primero la sesión: esto hace que la página se arme al momento de entrar
  const today = todayISO();
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  after(() => syncIfStale(supabase)); // trae actividades nuevas de Strava si pasó más de media hora, sin frenar la pantalla
  const foodDay = foodDayISO(); // hasta las 4 de la mañana, lo que comés cuenta para el día anterior
  const [{ data: w }, { data: m }, { data: a }, { data: acts }, { data: conn }, rec] = await Promise.all([
    supabase.from("weigh_ins").select("measured_on, measured_at, created_at, weight_kg").order("measured_on", { ascending: true }),
    supabase.from("meals").select("meal_type, kcal, protein_g, carbs_g, fat_g").eq("eaten_on", foodDay),
    supabase.from("anthropometry").select("measured_on, sum_6_skinfolds, weight_kg, fat_mass_kg")
      .order("measured_on", { ascending: false }).limit(1),
    supabase.from("activities").select("sport_type, distance_m, moving_time_s").gte("start_date_local", weekStart(today)),
    supabase.from("strava_connections").select("athlete_id").maybeSingle(),
    loadRecovery(supabase, addDays(today, -40)),
  ]);
  const [plan, gym, loadActs, todayEvents, todayOv] = await Promise.all([loadPlan(supabase), loadGym(supabase), loadActivities(supabase), loadEvents(supabase, today, today), loadOverrides(supabase, today, today)]);
  const nutP = nutritionContext(supabase, today, plan.week);
  const loadNow = loadSeries(loadActs, today).at(-1);
  const nut = await nutP;
  const acwr = acwrZone(loadNow?.acwr ?? null);

  // Hoy
  // Lo que toca hoy: la semana tipo, salvo que un evento del calendario la reemplace
  const todayEff = effectiveDay(plan.week, occurrences(todayEvents, today, today), today, todayOv);
  const todayPlan = plan.week[weekday] || todayEff.overridden || todayEff.moved ? { weekday, kind: todayEff.kind, routineId: todayEff.routineId, label: todayEff.label } : null;
  const todayRoutine = plan.routines.find((r) => r.id === todayPlan?.routineId);
  const phase = phaseOn(plan.phases, today);
  const doneToday = gym.sessions.filter((s) => s.date === today);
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
  // La composición se ancla al último ISAK (no a la balanza)
  const st = a?.[0];
  const anchor = st && toNum(st.weight_kg) && toNum(st.fat_mass_kg)
    ? { date: st.measured_on as string, weight: toNum(st.weight_kg)!, fatKg: toNum(st.fat_mass_kg)!, sum6: toNum(st.sum_6_skinfolds) } : null;
  const trip = plan.goals.find((g) => !g.done && g.due && g.due > today && /b[uú]zios/i.test(g.title))
    ?? plan.goals.find((g) => !g.done && g.due && g.due > today);
  const proj = trip ? projectWeight(raw, today, trip.due!, anchor) : null;

  // Gimnasio
  const weeks = muscleWeeks(gym.sessions, gym.catalog, weekStart(today), 4).map((w) => ({
    ...w,
    sports: loadActs.filter((x) => isLegSport(x.sport) && x.date >= w.start && x.date <= addDays(w.start, 6))
      .map((x) => ({ name: sportLabel(x.sport), minutes: x.minutes })),
  }));
  const series = progressionSeries(gym.sessions, gym.catalog);
  const firstToday = todayRoutine?.exercises.map((e) => e.exercise).find((n) => n && series.some((s) => s.name === n)) ?? undefined;

  const alerts = buildAlerts({
    today, sessions: gym.sessions, cat: gym.catalog, lastWeighIn: raw.at(-1)?.date ?? null,
    protein: eaten.p, proteinTarget: target?.p ?? null, lastNight: rec.at(-1), hour: hourAR(),
    legSportDates: loadActs.filter((x) => isLegSport(x.sport)).map((x) => x.date), acwr: loadNow?.acwr ?? null, restDay,
  });

  const nextGoals = plan.goals.filter((g) => !g.done && g.due && g.due >= today).slice(0, 3);
  const cardioWeek = (acts ?? []).filter((r) => !isStrength(r.sport_type));
  const weekSec = cardioWeek.reduce((s, r) => s + (r.moving_time_s ?? 0), 0);
  const weekRunKm = (acts ?? []).filter((r) => isRun(r.sport_type)).reduce((s, r) => s + (toNum(r.distance_m) ?? 0), 0) / 1000;
  const study = a?.[0];

  return (
    <>
      <PageHeader title="Panel" subtitle={<Today />} action={<RefreshAll />} />
      <Alerts alerts={alerts} />

      <div className="mb-3 grid gap-3 lg:grid-cols-2">
        <Card title="Hoy">
          <RecoveryLight ready={ready} restDay={restDay} />
          <div className="mt-4">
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
        <Card title={foodDay === today ? "Macros de hoy" : "Macros de anoche (cuenta para ayer)"}>
          <MacroDay eaten={eaten} target={target} meals={meals}
            label={`${target.kind === "descanso" ? "Día de descanso" : "Día de entreno"} · ${fmt(target.kcal, 0)} kcal`} />
          <Link href="/alimentacion" className="mt-3 inline-block text-xs text-accent hover:underline">Ver comidas del día</Link>
        </Card>
      </div>

      <div className="mb-3 grid gap-3 lg:grid-cols-2">
        <Card title="Tendencia de peso">
          <WeightTrend raw={raw} goalDown />
        </Card>
        <Card title="Series por músculo">
          <MuscleVolume weeks={weeks} />
        </Card>
      </div>

      <div className="mb-6 grid gap-3 lg:grid-cols-2">
        <Card title="Progresión por ejercicio">
          <ExerciseProgress series={series} initial={firstToday} />
        </Card>
        <Card title={trip ? `Proyección a ${trip.title} (${shortDate(trip.due!)})` : "Proyección"}>
          {!trip ? (
            <p className="text-sm text-muted">Cargá un objetivo con fecha (por ejemplo, el viaje a Búzios) en <Link href="/objetivos" className="text-accent hover:underline">Objetivos</Link>.</p>
          ) : proj ? (
            <WeightProjection p={proj} today={today} target={trip.due!} targetLabel={`el ${shortDate(trip.due!)}`} raw={raw} />
          ) : (
            <p className="text-sm text-muted">
              Faltan {daysBetween(today, trip.due!)} días. Para proyectar necesito al menos 4 pesajes que cubran 10 días o más
              (de las últimas 4 semanas). Hoy hay {raw.filter((r) => r.date >= addDays(today, -28)).length}.
            </p>
          )}
        </Card>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Suma 6 pliegues" value={fmt(toNum(study?.sum_6_skinfolds))} unit="mm"
          hint={study ? `Estudio del ${shortDate(study.measured_on)}` : "Cargalo en Cuerpo → Antropometría"} />
        <Stat label="Cardio esta semana" value={conn ? fmtDuration(weekSec) : "—"}
          hint={conn ? `${fmt(weekRunKm)} km de carrera · ${cardioWeek.length} sesiones` : "Conectá Strava en Entrenamientos"} />
        <Link href="/cuerpo/recuperacion" className="rounded-xl transition-colors hover:bg-foreground/[0.02]">
          <Stat label="HRV anoche" value={rec.at(-1)?.hrv != null ? String(rec.at(-1)!.hrv) : "—"} unit="ms"
            hint={ready ? `${ready.verdict.title} · ver recuperación` : "Se sincroniza desde Garmin"} />
        </Link>
        <Link href="/entrenamientos/carga" className="rounded-xl transition-colors hover:bg-foreground/[0.02]">
          <Stat label="ACWR" value={loadNow?.acwr != null ? fmt(loadNow.acwr, 2) : "—"}
            hint={acwr ? `${LEVEL_UI[acwr.level].icon} ${acwr.label} · ver carga` : "Faltan 4 semanas de datos"} />
        </Link>
      </div>

      <div className="mb-6">
        <Card title="Próximos objetivos">
          {nextGoals.length === 0 ? (
            <p className="text-sm text-muted">No tenés objetivos con fecha por delante. Cargalos en <Link href="/objetivos" className="text-accent hover:underline">Objetivos</Link>.</p>
          ) : (
            <ul className="space-y-3">
              {nextGoals.map((g, i) => {
                const d = daysBetween(today, g.due!);
                return (
                  <li key={g.id}>
                    <div className="flex items-baseline justify-between gap-3">
                      <span className={i === 0 ? "text-lg font-medium" : "font-medium"}>{g.title}</span>
                      <span className={`shrink-0 tabular-nums ${i === 0 ? "text-accent" : "text-sm text-muted"}`}>
                        {d === 0 ? "¡Hoy!" : d === 1 ? "Mañana" : `${d} días`}
                      </span>
                    </div>
                    <p className="text-xs text-muted">{shortDate(g.due!)}{g.detail && ` · ${g.detail}`}</p>
                  </li>
                );
              })}
            </ul>
          )}
          <Link href="/objetivos" className="mt-3 inline-block text-xs text-accent hover:underline">Ver todos los objetivos y fases</Link>
        </Card>
      </div>

      <h2 className="mb-3 text-sm font-medium text-muted">Secciones</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {NAV_ITEMS.filter((i) => i.href !== "/").map((item) => (
          <Link key={item.href} href={item.href}
            className="group flex items-start gap-3 rounded-xl border border-line bg-panel p-4 transition-colors hover:border-accent/50">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-foreground/5 text-accent">
              <Icon name={item.icon} />
            </span>
            <span>
              <span className="block font-medium group-hover:text-accent">{item.label}</span>
              <span className="block text-sm text-muted">{item.description}</span>
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}
