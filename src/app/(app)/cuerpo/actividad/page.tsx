// Cuerpo → Actividad: pasos (NEAT) contra la meta del reloj y gasto calórico diario de Garmin.
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { addDays, fmt, todayISO, toNum } from "@/lib/format";
import { TrendChart } from "@/components/TrendChart";
import { CUERPO_TABS, RangePicker, Tabs } from "@/components/Tabs";
import { Card, PageHeader, Stat } from "@/components/ui";

export const metadata: Metadata = { title: "Actividad" };
const RANGES = [30, 90, 365];
const DEFAULT_GOAL = 8000;

export default async function ActividadPage(props: PageProps<"/cuerpo/actividad">) {
  const sp = await props.searchParams;
  const range = RANGES.includes(Number(sp.dias)) ? Number(sp.dias) : 30;
  const supabase = await createClient();
  const today = todayISO();
  const { data } = await supabase.from("garmin_daily")
    .select("day, steps, steps_goal, kcal_total, kcal_active, kcal_bmr")
    .gte("day", addDays(today, -range - 6)).order("day");
  const rows = (data ?? []).map((r) => ({
    date: r.day as string, steps: toNum(r.steps), goal: toNum(r.steps_goal),
    kcal: toNum(r.kcal_total), active: toNum(r.kcal_active), bmr: toNum(r.kcal_bmr),
  }));
  const goal = [...rows].reverse().find((r) => r.goal)?.goal ?? DEFAULT_GOAL;
  // Días cerrados del período (hoy todavía suma y no entra en promedios)
  const closed = rows.filter((r) => r.date < today && r.date > addDays(today, -range - 1));
  const mean = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const last = (n: number) => closed.filter((r) => r.date >= addDays(today, -n));
  const stepDays = closed.filter((r) => r.steps != null);
  const metPct = stepDays.length ? stepDays.filter((r) => r.steps! >= (r.goal ?? goal)).length / stepDays.length : null;
  const todayRow = rows.find((r) => r.date === today);

  const stepSeries = rows.filter((r) => r.steps != null && r.date > addDays(today, -range)).map((r) => ({ date: r.date, value: r.steps! }));
  const kcalSeries = closed.filter((r) => r.kcal != null).map((r) => ({ date: r.date, value: r.kcal! }));
  const bmr7 = mean(last(7).map((r) => r.bmr)), act7 = mean(last(7).map((r) => r.active));

  return (
    <>
      <PageHeader title="Cuerpo" subtitle="Pesajes, antropometría, recuperación y actividad" />
      <Tabs items={CUERPO_TABS} active="/cuerpo/actividad" />
      <RangePicker base="/cuerpo/actividad" current={range} options={RANGES} />

      <h2 className="mb-3 text-sm font-medium text-muted">Pasos</h2>
      <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Hoy (hasta ahora)" value={todayRow?.steps != null ? fmt(todayRow.steps, 0) : "—"} hint={`Meta del reloj: ${fmt(goal, 0)}`} />
        <Stat label="Promedio 7 días" value={mean(last(7).map((r) => r.steps)) != null ? fmt(mean(last(7).map((r) => r.steps))!, 0) : "—"} hint="Días completos" />
        <Stat label="Promedio 30 días" value={mean(last(30).map((r) => r.steps)) != null ? fmt(mean(last(30).map((r) => r.steps))!, 0) : "—"} hint="Días completos" />
        <Stat label="Días con la meta" value={metPct != null ? `${fmt(metPct * 100, 0)} %` : "—"} hint={`${stepDays.filter((r) => r.steps! >= (r.goal ?? goal)).length} de ${stepDays.length} días del período`} />
      </div>
      <Card title="Pasos por día" className="mb-6">
        <TrendChart data={stepSeries} unit="pasos" kind="bar" decimals={0} target={goal} targetLabel="Meta" height={220} />
        <p className="mt-6 text-xs text-muted">Los pasos son el gasto que no es ejercicio (NEAT): en definición, mantenerlos altos ayuda tanto como el cardio.</p>
      </Card>

      <h2 className="mb-3 text-sm font-medium text-muted">Gasto calórico (Garmin)</h2>
      <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Promedio 7 días" value={mean(last(7).map((r) => r.kcal)) != null ? fmt(mean(last(7).map((r) => r.kcal))!, 0) : "—"} unit="kcal" hint="Total por día" />
        <Stat label="Promedio 30 días" value={mean(last(30).map((r) => r.kcal)) != null ? fmt(mean(last(30).map((r) => r.kcal))!, 0) : "—"} unit="kcal" />
        <Stat label="Basal (7 días)" value={bmr7 != null ? fmt(bmr7, 0) : "—"} unit="kcal" hint="Lo que gastás en reposo" />
        <Stat label="Actividad (7 días)" value={act7 != null ? fmt(act7, 0) : "—"} unit="kcal" hint="Pasos + entrenamiento" />
      </div>
      <Card title="Gasto total por día (kcal)">
        <TrendChart data={kcalSeries} unit="kcal" kind="bar" decimals={0} height={220} />
        <p className="mt-6 text-xs text-muted">Estimación del reloj (metabolismo basal + actividad). Solo días completos. Se compara con lo que comiste en Nutrición → Balance.</p>
      </Card>
    </>
  );
}
