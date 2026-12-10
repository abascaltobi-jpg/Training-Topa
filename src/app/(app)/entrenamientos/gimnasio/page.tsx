// Gimnasio: sesiones de fuerza, series por grupo muscular, ejercicios con récords y 1RM estimado.
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { addDays, fmt, fmtDelta, shortDate, todayISO } from "@/lib/format";
import { MUSCLE_ORDER, exercisesByMuscle, loadGym, setsByMuscle, summarizeExercises } from "@/lib/gym";
import { fmtDuration, weekStart } from "@/lib/training";
import { loadPlan, routineFor } from "@/lib/plan";
import { ENTRENAMIENTOS_TABS, FUERZA_TABS, Tabs } from "@/components/Tabs";
import { GymExplorer, type ExerciseRow, type SessionRow } from "@/components/GymExplorer";
import { TrendChart } from "@/components/TrendChart";
import { Card, PageHeader, Stat } from "@/components/ui";
import { GarminSync } from "@/components/GarminSync";
import { MuscleVolume } from "@/components/MuscleVolume";
import { MuscleHeatmap } from "@/components/MuscleHeatmap";
import { ExerciseProgress } from "@/components/ExerciseProgress";
import { muscleWeeks } from "@/lib/muscleWeek";
import { progressionSeries } from "@/lib/dashboard";
import { loadActivities } from "@/lib/load";
import { isLegSport, sportLabel } from "@/lib/training";
import { garminSyncConfigured, lastGarminData, lastGarminRun } from "@/lib/garminSync";


export const metadata: Metadata = { title: "Fuerza" };

export default async function GimnasioPage(props: PageProps<"/entrenamientos/gimnasio">) {
  const sp = await props.searchParams;
  const supabase = await createClient();
  const [gLast, gRun] = await Promise.all([lastGarminData(supabase), lastGarminRun()]);
  const garmin = <div className="mb-4"><GarminSync lastData={gLast} run={gRun} configured={garminSyncConfigured()} /></div>;
  const today = todayISO();
  const [{ sessions, catalog }, plan, acts] = await Promise.all([loadGym(supabase), loadPlan(supabase), loadActivities(supabase)]);

  const thisMonday = weekStart(today);
  const from12 = addDays(thisMonday, -7 * 11);
  const weeks = Array.from({ length: 12 }, (_, i) => addDays(from12, 7 * i));
  const inWeek = (w: string) => sessions.filter((s) => weekStart(s.date) === w);
  const byWeek = weeks.map((w) => {
    const list = inWeek(w);
    return {
      week: w, sessions: list.length,
      sets: list.reduce((n, s) => n + s.sets.length, 0),
      tons: list.reduce((n, s) => n + s.volume, 0) / 1000,
    };
  });
  const thisWeek = byWeek.at(-1)!;
  const prev4 = byWeek.slice(-5, -1);
  const avg = (k: "sessions" | "sets" | "tons") => prev4.reduce((n, w) => n + w[k], 0) / 4;

  // Series por grupo muscular: últimos 7 días contra el promedio semanal de las 4 semanas anteriores
  const last7 = sessions.filter((s) => s.date > addDays(today, -7));
  const prev28 = sessions.filter((s) => s.date <= addDays(today, -7) && s.date > addDays(today, -35));
  const now = setsByMuscle(last7, catalog);
  const before = setsByMuscle(prev28, catalog);
  const muscles = MUSCLE_ORDER.map((m) => ({ m, now: now.byMuscle[m] ?? 0, avg: (before.byMuscle[m] ?? 0) / 4 }))
    .filter((r) => r.now > 0 || r.avg > 0);
  const scale = Math.max(20, ...muscles.map((r) => Math.max(r.now, r.avg)));


  const exercises = summarizeExercises(sessions, addDays(today, -28), catalog)
    .sort((a, b) => b.lastDate.localeCompare(a.lastDate) || b.sessions - a.sessions);

  // Datos para el explorador (el filtro por músculo corre en el teléfono, sin recargar)
  const sel = typeof sp.musculo === "string" && MUSCLE_ORDER.includes(sp.musculo) ? sp.musculo : null;
  const weekMuscles = weeks.map((w) => ({ w, by: setsByMuscle(inWeek(w), catalog).byMuscle }));
  const weekly = Object.fromEntries(muscles.map((r) => [r.m, weekMuscles.map((x) => ({ date: x.w, value: x.by[r.m] ?? 0 }))]));
  const exRows: ExerciseRow[] = exercises.map((e) => ({
    name: e.name, label: catalog.label(e.name), muscles: catalog.muscles(e.name), sessions: e.sessions, lastDate: e.lastDate,
    best: e.bodyweight ? `${e.bestReps ?? "—"} reps` : e.bestWeight ? `${fmt(e.bestWeight, e.bestWeight % 1 ? 1 : 0)} kg × ${e.bestWeightReps}` : "—",
    bestE1rm: e.bestE1rm ?? null, recentE1rm: e.recentE1rm ?? null,
  }));
  const sessionRows: SessionRow[] = sessions.slice(0, 200).map((s) => ({
    id: s.id, date: s.date, time: s.time, name: s.name, routine: routineFor(s, plan.routines)?.routine.name ?? null,
    exercises: [...new Set(s.sets.map((x) => x.exercise))].filter((n) => n !== "Unknown").slice(0, 4).map((n) => catalog.label(n)).join(" · ") || "Ejercicios sin identificar",
    muscles: [...new Set(s.sets.filter((x) => !x.warmup).flatMap((x) => catalog.muscles(x.exercise)))],
    sets: s.sets.length, tons: s.volume / 1000, duration: fmtDuration(s.durationS), avgHr: s.avgHr ?? null,
  }));

  if (!sessions.length) {
    return (
      <>
        <PageHeader title="Entrenamientos" subtitle="Registro, volumen, rendimiento y progreso" />
        <Tabs items={ENTRENAMIENTOS_TABS} active="/entrenamientos/gimnasio" />
        <Tabs items={FUERZA_TABS} active="/entrenamientos/gimnasio" sub />
        {garmin}
        <Card><p className="text-sm text-muted">Todavía no hay sesiones de fuerza. Se cargan solas desde Garmin dos veces por día.</p></Card>
      </>
    );
  }

  // Series efectivas por grupo (mapeo del entrenador), con los deportes de pierna de cada semana
  const groupWeeks = muscleWeeks(sessions, catalog, thisMonday, 8).map((w) => ({
    ...w,
    sports: acts.filter((x) => isLegSport(x.sport) && x.date >= w.start && x.date <= addDays(w.start, 6))
      .map((x) => ({ name: sportLabel(x.sport), minutes: x.minutes })),
  }));

  return (
    <>
      <PageHeader title="Entrenamientos" subtitle="Registro, volumen, rendimiento y progreso" />
      <Tabs items={ENTRENAMIENTOS_TABS} active="/entrenamientos/gimnasio" />
        <Tabs items={FUERZA_TABS} active="/entrenamientos/gimnasio" sub />
      {garmin}

      <h2 className="mb-3 text-sm font-medium text-muted">Esta semana (desde el lunes {shortDate(thisMonday)})</h2>
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Sesiones" value={String(thisWeek.sessions)} hint={`Promedio 4 semanas previas: ${fmt(avg("sessions"))}`} />
        <Stat label="Series" value={String(thisWeek.sets)} hint={`Promedio: ${fmt(avg("sets"), 0)} (${fmtDelta(thisWeek.sets - avg("sets"), 0)})`} />
        <Stat label="Volumen" value={fmt(thisWeek.tons)} unit="t" hint={`Kilos × repeticiones. Promedio: ${fmt(avg("tons"))} t`} />
      </div>

      <div className="mb-6 grid gap-3 lg:grid-cols-2">
        <Card title="Series por semana · últimas 12 semanas">
          <TrendChart data={byWeek.map((w) => ({ date: w.week, value: w.sets }))} unit="series" decimals={0} kind="bar" period="week" height={200} />
        </Card>
        <Card title="Volumen por semana (toneladas levantadas)">
          <TrendChart data={byWeek.map((w) => ({ date: w.week, value: Math.round(w.tons * 10) / 10 }))} unit="t" kind="bar" period="week" height={200} />
        </Card>
      </div>

      <div className="mb-6 grid gap-3 lg:grid-cols-2">
        <Card title="Series por grupo muscular">
          <MuscleVolume weeks={groupWeeks.slice(-4)} />
        </Card>
        <Card title="Progresión · 1RM estimado">
          <ExerciseProgress series={progressionSeries(sessions, catalog)} />
        </Card>
      </div>

      <Card title="Mapa de calor · series por grupo, últimas 8 semanas" className="mb-6">
        <MuscleHeatmap weeks={groupWeeks} />
      </Card>

      <GymExplorer muscles={muscles} scale={scale} byMuscle={now.byMuscle} exercisesBy={exercisesByMuscle(last7, catalog)}
        weekly={weekly} exercises={exRows} sessions={sessionRows} unknown={now.unknown} initial={sel} />
    </>
  );
}
