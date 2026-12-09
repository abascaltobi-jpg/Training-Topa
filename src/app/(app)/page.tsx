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
          <p className="text-sm text-muted">Todavía no hay rutinas cargadas. En la etapa 5 acá vas a ver qué te toca hoy.</p>
        </Card>
        <Card title="Próximo objetivo">
          <p className="text-sm text-muted">Todavía no hay objetivos. En la etapa 5 vas a poder crearlos con fecha.</p>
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
