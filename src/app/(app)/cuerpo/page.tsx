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
    .select("id, measured_on, weight_kg, body_fat_pct, muscle_pct, visceral_fat, notes")
    .gte("measured_on", addDays(today, -400))
    .order("measured_on", { ascending: true })
    .order("created_at", { ascending: true });

  const rows = (data ?? []).map((r) => ({
    id: r.id as string,
    date: r.measured_on as string,
    value: toNum(r.weight_kg)!,
    fat: toNum(r.body_fat_pct),
    muscle: toNum(r.muscle_pct),
    visceral: toNum(r.visceral_fat),
    notes: r.notes as string | null,
  }));
  const withAvg = movingAverage(rows, 7);
  const last = withAvg.at(-1);
  const avgNow = last?.avg ?? null;
  const avg7ago = avgAt(withAvg, addDays(last?.date ?? today, -7));
  const avg30ago = avgAt(withAvg, addDays(last?.date ?? today, -30));
  // Para % grasa, % músculo y visceral: último valor y cambio contra la medición anterior
  const lastTwo = (k: "fat" | "muscle" | "visceral") => {
    const s = rows.filter((r) => r[k] !== null);
    const a = s.at(-1), b = s.at(-2);
    return { value: a?.[k] ?? null, hint: a ? (b ? `${fmtDelta(a[k]! - b[k]!)} vs. ${shortDate(b.date)}` : shortDate(a.date)) : "Sin datos",
      series: s.filter((r) => r.date >= addDays(today, -days)).map((r) => ({ date: r.date, value: r[k]! })) };
  };
  const fat = lastTwo("fat"), muscle = lastTwo("muscle"), visceral = lastTwo("visceral");
  const visceralLevel = visceral.value === null ? null : visceral.value <= 9 ? "Normal (1–9)" : visceral.value <= 14 ? "Alto (10–14)" : "Muy alto (15–30)";
  const chartData = withAvg.filter((r) => r.date >= addDays(today, -days));

  return (
    <>
      <PageHeader title="Cuerpo" subtitle="Pesajes, antropometría y recuperación" />
      <Tabs items={CUERPO_TABS} active="/cuerpo" />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Peso (prom. 7 días)" value={fmt(avgNow)} unit="kg"
          hint={last ? `Último: ${fmt(last.value)} kg · 7 días: ${fmtDelta(avgNow !== null && avg7ago !== null ? avgNow - avg7ago : null) ?? "—"} · 30 días: ${fmtDelta(avgNow !== null && avg30ago !== null ? avgNow - avg30ago : null) ?? "—"}` : "Sin datos"} />
        <Stat label="% grasa" value={fmt(fat.value)} unit="%" hint={fat.hint} />
        <Stat label="% músculo" value={fmt(muscle.value)} unit="%" hint={muscle.hint} />
        <Stat label="Grasa visceral" value={fmt(visceral.value, 0)} unit="nivel" hint={visceralLevel ? `${visceralLevel} · ${visceral.hint}` : visceral.hint} />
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
              <Field name="body_fat_pct" label="% grasa" unit="%" placeholder="17,6" />
              <Field name="muscle_pct" label="% músculo" unit="%" placeholder="38,5" />
              <Field name="visceral_fat" label="Grasa visceral" unit="nivel" placeholder="5" />
              <Field name="notes" label="Nota" type="text" placeholder="ej.: post fondo" />
            </div>
            <p className="mt-3 text-xs text-muted">Copiá los 4 valores que te da la Omron. Consejo: pesate siempre en las mismas condiciones (al levantarte, después del baño, sin ropa): la bioimpedancia cambia mucho según cuánta agua tengas.</p>
          </ActionForm>
        </Card>
      </div>

      <div className="mb-6 grid gap-3 lg:grid-cols-3">
        <Card title="% grasa"><TrendChart data={fat.series} unit="%" height={160} /></Card>
        <Card title="% músculo"><TrendChart data={muscle.series} unit="%" height={160} /></Card>
        <Card title="Grasa visceral (nivel)"><TrendChart data={visceral.series} unit="" decimals={0} height={160} /></Card>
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
                  <th className="py-2 pr-4 text-right font-normal">% músculo</th>
                  <th className="py-2 pr-4 text-right font-normal">Visceral</th>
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
                    <td className="py-2 pr-4 text-right">{fmt(r.visceral, 0)}</td>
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
