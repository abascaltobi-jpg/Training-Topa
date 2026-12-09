// Panel principal: la primera pantalla que ves al entrar.
import Link from "next/link";
import { NAV_ITEMS } from "@/lib/nav";
import { Icon } from "@/components/Icon";
import { Card, PageHeader, Stat } from "@/components/ui";
import { Today } from "@/components/Today";
import { createClient } from "@/lib/supabase/server";
import { addDays, fmt, fmtDelta, shortDate, todayISO, toNum } from "@/lib/format";
import { avgAt, movingAverage } from "@/lib/stats";
import { syncIfStale } from "@/lib/strava";
import { fmtDuration, isRun, weekStart } from "@/lib/training";
import { HRV_STATUS, loadRecovery, readiness } from "@/lib/recovery";
import { loadGym } from "@/lib/gym";
import { DAY_KINDS, PHASE_KINDS, daysBetween, exerciseLabel, loadPlan, phaseOn, routineFor, suggest } from "@/lib/plan";

export default async function Home() {
  const supabase = await createClient(); // primero la sesión: esto hace que la página se arme al momento de entrar
  const today = todayISO();
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  await syncIfStale(supabase); // trae actividades nuevas de Strava si pasó más de media hora
  const [{ data: w }, { data: m }, { data: a }, { data: t }, { data: acts }, { data: conn }, rec] = await Promise.all([
    supabase.from("weigh_ins").select("measured_on, weight_kg").gte("measured_on", addDays(today, -40))
      .order("measured_on", { ascending: true }),
    supabase.from("meals").select("kcal, protein_g").eq("eaten_on", today),
    supabase.from("anthropometry").select("measured_on, sum_6_skinfolds")
      .order("measured_on", { ascending: false }).limit(1),
    supabase.from("nutrition_targets").select("kcal, protein_g").eq("weekday", weekday).maybeSingle(),
    supabase.from("activities").select("sport_type, distance_m, moving_time_s").gte("start_date_local", weekStart(today)),
    supabase.from("strava_connections").select("athlete_id").maybeSingle(),
    loadRecovery(supabase, addDays(today, -40)),
  ]);
  const [plan, gym] = await Promise.all([loadPlan(supabase), loadGym(supabase)]);
  const todayPlan = plan.week[weekday];
  const todayRoutine = plan.routines.find((r) => r.id === todayPlan?.routineId);
  const phase = phaseOn(plan.phases, today);
  const doneToday = gym.sessions.filter((s) => s.date === today);
  const nextGoals = plan.goals.filter((g) => !g.done && g.due && g.due >= today).slice(0, 3);
  const ready = readiness(rec, today);
  const lastRec = rec.at(-1);
  const weekSec = (acts ?? []).reduce((s, r) => s + (r.moving_time_s ?? 0), 0);
  const weekRunKm = (acts ?? []).filter((r) => isRun(r.sport_type)).reduce((s, r) => s + (toNum(r.distance_m) ?? 0), 0) / 1000;
  const kcalTarget = toNum(t?.kcal);
  const protTarget = toNum(t?.protein_g);
  const weights = movingAverage((w ?? []).map((r) => ({ date: r.measured_on as string, value: toNum(r.weight_kg)! })));
  const lastW = weights.at(-1);
  const avg7ago = lastW ? avgAt(weights, addDays(lastW.date, -7)) : null;
  const kcal = (m ?? []).reduce((s, r) => s + (toNum(r.kcal) ?? 0), 0);
  const prot = (m ?? []).reduce((s, r) => s + (toNum(r.protein_g) ?? 0), 0);
  const study = a?.[0];

  return (
    <>
      <PageHeader title="Panel" subtitle={<Today />} />

      {/* Indicadores clave. Por ahora vacíos: se llenan en las etapas 2 a 6. */}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Peso (prom. 7 días)" value={fmt(lastW?.avg)} unit="kg"
          hint={lastW ? `${fmtDelta(avg7ago !== null ? lastW.avg - avg7ago : null) ?? "±0"} kg en 7 días` : "Cargalo en Cuerpo"} />
        <Stat label="Hoy comiste" value={fmt(kcal, 0)} unit="kcal" 
          hint={kcalTarget
            ? `${kcalTarget - kcal >= 0 ? `Te faltan ${fmt(kcalTarget - kcal, 0)} kcal` : `Te pasaste ${fmt(kcal - kcalTarget, 0)} kcal`}${protTarget ? ` · ${fmt(Math.max(protTarget - prot, 0), 0)} g de proteínas` : ""}`
            : `${fmt(prot, 0)} g de proteínas`} />
        <Stat label="Suma 6 pliegues" value={fmt(toNum(study?.sum_6_skinfolds))} unit="mm"
          hint={study ? `Estudio del ${shortDate(study.measured_on)}` : "Cargalo en Cuerpo → Antropometría"} />
        <Stat label="Entrenamiento esta semana" value={conn ? fmtDuration(weekSec) : "—"}
          hint={conn ? `${fmt(weekRunKm)} km de carrera · ${(acts ?? []).length} sesiones` : "Conectá Strava en Entrenamientos"} />
        <Link href="/cuerpo/recuperacion" className="rounded-xl transition-colors hover:bg-white/[0.02]">
          <Stat label="HRV anoche" value={lastRec?.hrv != null ? String(lastRec.hrv) : "—"} unit="ms"
            hint={ready ? `${ready.verdict.title} · ver recuperación` : lastRec?.hrvStatus ? `Estado: ${HRV_STATUS[lastRec.hrvStatus] ?? lastRec.hrvStatus}` : "Se sincroniza desde Garmin"} />
        </Link>
        <Stat label="ACWR" value="—" hint="Se calcula en la etapa 6" />
      </div>

      <div className="mb-6 grid gap-3 lg:grid-cols-2">
        <Card title="Entrenamiento de hoy">
          {!todayPlan ? (
            <p className="text-sm text-muted">No hay nada planificado para hoy. Armá tu semana tipo en <Link href="/calendario" className="text-accent hover:underline">Calendario</Link>.</p>
          ) : (
            <>
              <p className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-lg font-medium">
                  {todayRoutine ? <Link href={`/entrenamientos/rutinas/${todayRoutine.id}`} className="hover:text-accent">{todayRoutine.name}</Link> : DAY_KINDS[todayPlan.kind]}
                </span>
                {todayPlan.label && <span className="text-sm text-muted">{todayPlan.label}</span>}
              </p>
              {phase && <p className="text-xs text-muted">{/^fase/i.test(phase.name) ? "" : "Fase: "}{phase.name} ({PHASE_KINDS[phase.kind].label.toLowerCase()})</p>}
              {doneToday.length > 0 && (
                <p className="mt-2 text-sm text-accent">
                  ✓ Ya entrenaste hoy: {doneToday.map((s) => routineFor(s, plan.routines)?.routine.name ?? s.name).join(", ")}
                </p>
              )}
              {ready && ready.verdict.level !== "ok" && todayPlan.kind !== "descanso" && (
                <p className="mt-2 text-sm text-muted">
                  <span className={ready.verdict.level === "bad" ? "text-red-400" : "text-amber-300"}>{ready.verdict.level === "bad" ? "■" : "▲"} {ready.verdict.title}.</span>{" "}
                  Mirá tu <Link href="/cuerpo/recuperacion" className="text-accent hover:underline">recuperación</Link> antes de ir a fondo.
                </p>
              )}
              {todayRoutine && todayRoutine.exercises.length > 0 && doneToday.length === 0 && (
                <ul className="mt-3 space-y-1 text-sm">
                  {todayRoutine.exercises.map((e) => (
                    <li key={e.id} className="flex justify-between gap-3">
                      <span className="truncate">{exerciseLabel(e, gym.catalog)}</span>
                      <span className="shrink-0 tabular-nums text-accent">{suggest(e, gym.sessions, gym.catalog, phase?.kind ?? "progresion", today).target}</span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </Card>
        <Card title="Próximo objetivo">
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
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-white/5 text-accent">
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
