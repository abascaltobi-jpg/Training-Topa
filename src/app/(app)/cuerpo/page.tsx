// Cuerpo → Pesajes: carga del peso de la balanza, tendencia y lista.
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { addDays, fmt, fmtDelta, shortDate, todayISO, toNum } from "@/lib/format";
import { avgAt, movingAverage } from "@/lib/stats";
import { addWeighIn, deleteWeighIn } from "../actions";
import { ActionForm, DeleteButton, Field } from "@/components/forms";
import { TrendChart } from "@/components/TrendChart";
import { CUERPO_TABS, RangePicker, Tabs } from "@/components/Tabs";
import { Card, PageHeader, Stat } from "@/components/ui";

export const metadata: Metadata = { title: "Cuerpo" };
const RANGES = [30, 90, 365];

export default async function CuerpoPage(props: PageProps<"/cuerpo">) {
  const sp = await props.searchParams;
  const days = RANGES.includes(Number(sp.dias)) ? Number(sp.dias) : 90;
  const supabase = await createClient(); // primero la sesión: esto hace que la página se arme al momento de entrar
  const today = todayISO();

  const { data } = await supabase
    .from("weigh_ins")
    .select("id, measured_on, weight_kg, body_fat_pct, muscle_mass_kg, water_pct, notes")
    .gte("measured_on", addDays(today, -400))
    .order("measured_on", { ascending: true })
    .order("created_at", { ascending: true });

  const rows = (data ?? []).map((r) => ({
    id: r.id as string,
    date: r.measured_on as string,
    value: toNum(r.weight_kg)!,
    fat: toNum(r.body_fat_pct),
    muscle: toNum(r.muscle_mass_kg),
    water: toNum(r.water_pct),
    notes: r.notes as string | null,
  }));
  const withAvg = movingAverage(rows, 7);
  const last = withAvg.at(-1);
  const avgNow = last?.avg ?? null;
  const avg7ago = avgAt(withAvg, addDays(last?.date ?? today, -7));
  const avg30ago = avgAt(withAvg, addDays(last?.date ?? today, -30));
  const lastFat = [...rows].reverse().find((r) => r.fat !== null)?.fat ?? null;
  const chartData = withAvg.filter((r) => r.date >= addDays(today, -days));

  return (
    <>
      <PageHeader title="Cuerpo" subtitle="Pesajes, antropometría y recuperación" />
      <Tabs items={CUERPO_TABS} active="/cuerpo" />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Último pesaje" value={fmt(last?.value)} unit="kg" hint={last ? shortDate(last.date) : "Sin datos"} />
        <Stat label="Promedio 7 días" value={fmt(avgNow)} unit="kg" hint="La tendencia real, sin el ruido diario" />
        <Stat label="Cambio en 7 días" value={fmtDelta(avgNow !== null && avg7ago !== null ? avgNow - avg7ago : null) ?? "—"} unit="kg" hint="Entre promedios de 7 días" />
        <Stat label="Cambio en 30 días" value={fmtDelta(avgNow !== null && avg30ago !== null ? avgNow - avg30ago : null) ?? "—"} unit="kg"
          hint={lastFat !== null ? `Último % grasa (balanza): ${fmt(lastFat)}%` : "Entre promedios de 7 días"} />
      </div>

      <div className="mb-6 grid gap-3 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-medium text-muted">Evolución del peso (kg)</h2>
            <RangePicker base="/cuerpo" current={days} options={RANGES} />
          </div>
          <TrendChart data={chartData} unit="kg" avgLabel="Promedio 7 días" />
        </Card>

        <Card title="Nuevo pesaje">
          <ActionForm action={addWeighIn}>
            <div className="grid grid-cols-2 gap-3">
              <Field name="measured_on" label="Fecha" type="date" defaultValue={today} required />
              <Field name="weight_kg" label="Peso" unit="kg" required placeholder="72,5" />
              <Field name="body_fat_pct" label="% grasa" unit="%" placeholder="opcional" />
              <Field name="muscle_mass_kg" label="Masa muscular" unit="kg" placeholder="opcional" />
              <Field name="water_pct" label="% agua" unit="%" placeholder="opcional" />
              <Field name="notes" label="Nota" type="text" placeholder="ej.: en ayunas" />
            </div>
            <p className="mt-3 text-xs text-muted">Consejo: pesate siempre en las mismas condiciones (al levantarte, después del baño, sin ropa).</p>
          </ActionForm>
        </Card>
      </div>

      <Card title="Registros">
        {rows.length === 0 ? (
          <p className="text-sm text-muted">Todavía no cargaste pesajes.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm tabular-nums">
              <thead className="text-left text-xs text-muted">
                <tr>
                  <th className="py-2 pr-4 font-normal">Fecha</th>
                  <th className="py-2 pr-4 text-right font-normal">Peso (kg)</th>
                  <th className="py-2 pr-4 text-right font-normal">Prom. 7d</th>
                  <th className="py-2 pr-4 text-right font-normal">% grasa</th>
                  <th className="py-2 pr-4 text-right font-normal">Músculo (kg)</th>
                  <th className="py-2 pr-4 text-right font-normal">% agua</th>
                  <th className="py-2 pr-4 font-normal">Nota</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {[...withAvg].reverse().slice(0, 60).map((r) => (
                  <tr key={r.id} className="border-t border-line">
                    <td className="py-2 pr-4">{shortDate(r.date)}</td>
                    <td className="py-2 pr-4 text-right font-medium">{fmt(r.value)}</td>
                    <td className="py-2 pr-4 text-right text-muted">{fmt(r.avg)}</td>
                    <td className="py-2 pr-4 text-right">{fmt(r.fat)}</td>
                    <td className="py-2 pr-4 text-right">{fmt(r.muscle)}</td>
                    <td className="py-2 pr-4 text-right">{fmt(r.water)}</td>
                    <td className="py-2 pr-4 text-muted">{r.notes}</td>
                    <td className="py-1 text-right"><DeleteButton action={deleteWeighIn} id={r.id} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
