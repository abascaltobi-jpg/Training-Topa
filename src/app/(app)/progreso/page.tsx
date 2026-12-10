// Progreso: lo de mediano plazo. Proyección al objetivo (con simulador de déficit), rachas, correlaciones,
// resumen semana por semana (deslizable), próximos objetivos e indicadores.
// (La progresión por ejercicio y las series por músculo están en Entrenamiento → Fuerza.)
import type { Metadata } from "next";
import Link from "next/link";
import { Card, PageHeader, Stat } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { addDays, fmt, foodDayISO, shortDate, todayISO, toNum } from "@/lib/format";
import { fmtDuration, isRun, isStrength, weekStart } from "@/lib/training";
import { acwrZone, loadActivities, loadSeries } from "@/lib/load";
import { LEVEL_UI } from "@/components/RecoveryLight";
import { daysBetween, loadPlan, routineFor } from "@/lib/plan";
import { projectWeight } from "@/lib/projection";
import { WeightProjection } from "@/components/WeightProjection";
import { ProjectionSimulator } from "@/components/ProjectionSimulator";
import { CorrelationScatter } from "@/components/CorrelationScatter";
import { loadGym } from "@/lib/gym";
import { dailyWeights, nutritionContext } from "@/lib/nutrition";
import { energyBalance, proteinAdherence, totalsByDay } from "@/lib/nutritionStats";
import { deficitVsWeight, loggingStreak, sleepVsGym, strength, trainingStreaks } from "@/lib/insights";
import { avgDelta, withAvg } from "@/lib/weightAvg";

export const metadata: Metadata = { title: "Progreso" };

export default async function ProgresoPage() {
  const supabase = await createClient();
  const today = todayISO();
  const foodDay = foodDayISO();
  const since = addDays(today, -180);
  const [{ data: w }, { data: a }, { data: conn }, plan, loadActs, gym, { data: gd }, { data: ms }] = await Promise.all([
    supabase.from("weigh_ins").select("measured_on, measured_at, created_at, weight_kg").order("measured_on", { ascending: true }),
    supabase.from("anthropometry").select("measured_on, sum_6_skinfolds, weight_kg, fat_mass_kg")
      .order("measured_on", { ascending: false }).limit(1),
    supabase.from("strava_connections").select("athlete_id").maybeSingle(),
    loadPlan(supabase), loadActivities(supabase), loadGym(supabase),
    supabase.from("garmin_daily").select("day, sleep_seconds, kcal_total").gte("day", since),
    supabase.from("meals").select("eaten_on, kcal, protein_g, carbs_g, fat_g").gte("eaten_on", since),
  ]);
  const nut = await nutritionContext(supabase, today, plan.week);

  // Peso y proyección. La composición se ancla al último ISAK (no a la balanza).
  const raw = dailyWeights(w ?? []).map((r) => ({ date: r.measured_on as string, value: toNum(r.weight_kg)! }));
  const st = a?.[0];
  const anchor = st && toNum(st.weight_kg) && toNum(st.fat_mass_kg)
    ? { date: st.measured_on as string, weight: toNum(st.weight_kg)!, fatKg: toNum(st.fat_mass_kg)!, sum6: toNum(st.sum_6_skinfolds) } : null;
  const trip = plan.goals.find((g) => !g.done && g.due && g.due > today && /b[uú]zios/i.test(g.title))
    ?? plan.goals.find((g) => !g.done && g.due && g.due > today);
  const proj = trip ? projectWeight(raw, today, trip.due!, anchor) : null;

  // Indicadores
  const loadNow = loadSeries(loadActs, today).at(-1);
  const acwr = acwrZone(loadNow?.acwr ?? null);
  const cardioWeek = loadActs.filter((x) => x.date >= weekStart(today) && !isStrength(x.sport));
  const weekMin = cardioWeek.reduce((s, x) => s + x.minutes, 0);
  const weekRunKm = cardioWeek.filter((x) => isRun(x.sport)).reduce((s, x) => s + x.km, 0);
  const nextGoals = plan.goals.filter((g) => !g.done && g.due && g.due >= today).slice(0, 3);

  // Simulador: arranca del peso de tendencia (o la media de 7 días si no hay proyección)
  const wa = withAvg(raw);
  const simStart = proj?.now ?? avgDelta(wa, 7).cur ?? raw.at(-1)?.value ?? null;

  // Nutrición y gasto (días cerrados)
  const totals = totalsByDay((ms ?? []).map((m) => ({ date: m.eaten_on as string, kcal: toNum(m.kcal), f: toNum(m.fat_g), c: toNum(m.carbs_g), p: toNum(m.protein_g) })));
  const burn = new Map((gd ?? []).filter((g) => g.kcal_total != null).map((g) => [g.day as string, Number(g.kcal_total)]));
  const sleep = new Map((gd ?? []).filter((g) => g.sleep_seconds != null).map((g) => [g.day as string, Number(g.sleep_seconds)]));
  const bal = energyBalance(totals, burn, foodDay, 180);
  const prot = proteinAdherence(totals, (d) => nut.forDate(d).p, foodDay, 60);

  // Correlaciones
  const gymPts = sleepVsGym(gym.sessions.filter((x) => x.date >= since).map((x) => ({ date: x.date, volume: x.volume, group: routineFor(x, plan.routines)?.routine.name ?? x.name })), sleep);
  const defPts = deficitVsWeight(bal.days, raw);
  const rText = (r: number | null, pos: string, neg: string) => r == null ? null : `relación ${strength(r)}${Math.abs(r) >= 0.3 ? `: ${r > 0 ? pos : neg}` : ""}. Que vayan juntas no prueba que una cause la otra.`;

  // Rachas
  const trainDays = new Set([...loadActs.map((x) => x.date), ...gym.sessions.map((x) => x.date)]);
  const tr = trainingStreaks(trainDays, today);
  const logStreak = loggingStreak(totals, foodDay);

  // Resumen semana por semana (las últimas 6, la actual primero)
  const weeks = Array.from({ length: 6 }, (_, i) => addDays(weekStart(today), -7 * i)).map((ws, i, arr) => {
    const end = addDays(ws, 6);
    const inW = (d: string) => d >= ws && d <= end;
    const wv = raw.filter((r) => inW(r.date)).map((r) => r.value);
    const prevStart = arr[i + 1] ?? addDays(ws, -7);
    const pv = raw.filter((r) => r.date >= prevStart && r.date < ws).map((r) => r.value);
    const mean = (xs: number[]) => (xs.length ? xs.reduce((a2, b) => a2 + b, 0) / xs.length : null);
    const days = [...totals.keys()].filter((d) => inW(d) && d < foodDay);
    const pDays = days.filter((d) => totals.get(d)!.p >= nut.forDate(d).p * 0.95).length;
    const bw = bal.days.filter((d) => inW(d.date));
    return {
      start: ws, current: i === 0,
      weight: mean(wv), dWeight: mean(wv) != null && mean(pv) != null ? mean(wv)! - mean(pv)! : null,
      gym: gym.sessions.filter((x) => inW(x.date)).length,
      runKm: loadActs.filter((x) => inW(x.date) && isRun(x.sport)).reduce((t, x) => t + x.km, 0),
      kcal: mean(days.map((d) => totals.get(d)!.kcal)), logged: days.length, pDays,
      balance: mean(bw.map((d) => d.diff)),
    };
  });

  return (
    <>
      <PageHeader title="Progreso" subtitle="Hacia dónde vas: proyección, rachas, correlaciones y objetivos" />

      <div className="mb-3 grid gap-3 lg:grid-cols-2">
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
          {trip && simStart != null && (
            <div className="mt-4 border-t border-line pt-4">
              <h3 className="mb-2 text-sm font-medium">¿Y si…? Simulador de déficit</h3>
              <ProjectionSimulator start={simStart} days={daysBetween(today, trip.due!)} targetLabel={`al ${shortDate(trip.due!).slice(0, -3)}`}
                anchor={anchor} observed={proj ? proj.deficit : null} />
            </div>
          )}
        </Card>
        <Card title="Próximos objetivos" href="/objetivos" hrefLabel="Todos">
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
        </Card>
      </div>

      <h2 className="mb-3 mt-6 text-sm font-medium text-muted">Semana por semana <span className="font-normal">· deslizá para ver las anteriores</span></h2>
      <div className="-mx-4 mb-6 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0" role="list" aria-label="Resumen de las últimas semanas">
        {weeks.map((x) => (
          <section key={x.start} role="listitem" className="w-[80%] shrink-0 snap-start rounded-xl border border-line bg-panel p-4 sm:w-72">
            <p className="text-xs text-muted">{x.current ? "Esta semana · " : ""}desde el {shortDate(x.start).slice(0, -3)}</p>
            <p className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-semibold tabular-nums">{x.weight != null ? `${fmt(x.weight, 1)} kg` : "—"}</span>
              {x.dWeight != null && <span className={`text-sm tabular-nums ${Math.abs(x.dWeight) < 0.05 ? "text-muted" : x.dWeight < 0 ? "text-good" : "text-bad"}`}>{x.dWeight < 0 ? "↓" : x.dWeight > 0 ? "↑" : "="} {fmt(Math.abs(x.dWeight), 1)}</span>}
            </p>
            <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm tabular-nums">
              <div><dt className="text-xs text-muted">Gym</dt><dd>{x.gym} {x.gym === 1 ? "sesión" : "sesiones"}</dd></div>
              <div><dt className="text-xs text-muted">Carrera</dt><dd>{fmt(x.runKm, 1)} km</dd></div>
              <div><dt className="text-xs text-muted">Comida (prom.)</dt><dd>{x.kcal != null ? `${fmt(x.kcal, 0)} kcal` : "—"}</dd></div>
              <div><dt className="text-xs text-muted">Proteína en meta</dt><dd>{x.logged ? `${x.pDays} de ${x.logged} días` : "—"}</dd></div>
              <div className="col-span-2"><dt className="text-xs text-muted">Balance (prom.)</dt>
                <dd className={x.balance == null ? "" : x.balance < 0 ? "text-good" : "text-warn"}>{x.balance != null ? `${x.balance < 0 ? "déficit" : "superávit"} ${fmt(Math.abs(x.balance), 0)} kcal/día` : "—"}</dd></div>
            </dl>
          </section>
        ))}
      </div>

      <h2 className="mb-3 text-sm font-medium text-muted">Rachas</h2>
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Proteína en meta" value={`${prot.current} ${prot.current === 1 ? "día" : "días"}`} hint={`Mejor racha (60 días): ${prot.best}`} />
        <Stat label="Registrando comidas" value={`${logStreak} ${logStreak === 1 ? "día" : "días"}`} hint="Días seguidos con algo cargado" />
        <Stat label="Días entrenados" value={`${tr.last7} de 7`} hint={`${tr.last30} en los últimos 30 días`} />
        <Stat label="Semanas con 3+ días" value={`${tr.weeks3} ${tr.weeks3 === 1 ? "semana" : "semanas"}`} hint="Seguidas, con 3 días o más de entrenamiento" />
      </div>

      <h2 className="mb-3 text-sm font-medium text-muted">Correlaciones (últimos 6 meses)</h2>
      <div className="mb-6 grid gap-3 lg:grid-cols-2">
        <Card title="Sueño vs rendimiento en el gym">
          <CorrelationScatter points={gymPts.points} r={gymPts.r} xLabel="Sueño la noche anterior" xUnit="h" yLabel="Volumen vs tu sesión típica de esa rutina" yUnit="%"
            rText={rText(gymPts.r, "las noches que dormís más, rendís más en el gym", "las noches que dormís más, rendís menos (raro: puede ser casualidad)")}
            empty="Hace falta sueño de Garmin y varias sesiones de cada rutina." />
        </Card>
        <Card title="Déficit vs cambio de peso">
          <CorrelationScatter points={defPts.points} r={defPts.r} xLabel="Balance promedio de la semana" xUnit="kcal/día" yLabel="Cambio de peso a la semana siguiente" yUnit="kg"
            rText={rText(defPts.r, "las semanas con más déficit, el peso baja más (lo esperable)", "las semanas con más déficit, el peso baja menos (raro: revisá cómo se cargan las comidas)")}
            empty="Hacen falta semanas con comidas cargadas (3+ días), gasto de Garmin y pesajes en esa semana y la siguiente." />
        </Card>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Suma 6 pliegues" value={fmt(toNum(st?.sum_6_skinfolds))} unit="mm"
          hint={st ? `Estudio del ${shortDate(st.measured_on)}` : "Cargalo en Cuerpo → Antropometría"} />
        <Stat label="Cardio esta semana" value={conn ? fmtDuration(weekMin * 60) : "—"}
          hint={conn ? `${fmt(weekRunKm)} km de carrera · ${cardioWeek.length} sesiones` : "Conectá Strava en Entrenamiento"} />
        <Link href="/entrenamientos/carga" className="col-span-2 rounded-xl transition-colors hover:bg-foreground/[0.02] lg:col-span-1">
          <Stat label="ACWR" value={loadNow?.acwr != null ? fmt(loadNow.acwr, 2) : "—"}
            hint={acwr ? `${LEVEL_UI[acwr.level].icon} ${acwr.label} · ver carga` : "Faltan 4 semanas de datos"} />
        </Link>
      </div>

      <p className="text-sm text-muted md:hidden">
        Más: <Link href="/calendario" className="text-accent hover:underline">Calendario</Link> ·{" "}
        <Link href="/objetivos" className="text-accent hover:underline">Objetivos</Link> ·{" "}
        <Link href="/informe" className="text-accent hover:underline">Informe semanal</Link>
      </p>
    </>
  );
}
