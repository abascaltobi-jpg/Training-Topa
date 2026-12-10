// Progreso: lo de mediano plazo. Proyección al objetivo, próximos objetivos e indicadores.
// (La progresión por ejercicio y las series por músculo están en Entrenamiento → Fuerza.)
import type { Metadata } from "next";
import Link from "next/link";
import { Card, PageHeader, Stat } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { addDays, fmt, shortDate, todayISO, toNum } from "@/lib/format";
import { dailyWeights } from "@/lib/nutrition";
import { fmtDuration, isRun, isStrength, weekStart } from "@/lib/training";
import { acwrZone, loadActivities, loadSeries } from "@/lib/load";
import { LEVEL_UI } from "@/components/RecoveryLight";
import { daysBetween, loadPlan } from "@/lib/plan";
import { projectWeight } from "@/lib/projection";
import { WeightProjection } from "@/components/WeightProjection";

export const metadata: Metadata = { title: "Progreso" };

export default async function ProgresoPage() {
  const supabase = await createClient();
  const today = todayISO();
  const [{ data: w }, { data: a }, { data: conn }, plan, loadActs] = await Promise.all([
    supabase.from("weigh_ins").select("measured_on, measured_at, created_at, weight_kg").order("measured_on", { ascending: true }),
    supabase.from("anthropometry").select("measured_on, sum_6_skinfolds, weight_kg, fat_mass_kg")
      .order("measured_on", { ascending: false }).limit(1),
    supabase.from("strava_connections").select("athlete_id").maybeSingle(),
    loadPlan(supabase), loadActivities(supabase),
  ]);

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

  return (
    <>
      <PageHeader title="Progreso" subtitle="Hacia dónde vas: proyección y objetivos" />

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
