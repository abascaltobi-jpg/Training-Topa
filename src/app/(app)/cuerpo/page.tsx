// Cuerpo → Balanza (Omron): SOLO la tendencia del peso (promedio de 7 días, un pesaje por día: el primero de la mañana).
// El % de grasa, % músculo y visceral de la balanza se muestran en gris como estimación ruidosa:
// no se usan para conclusiones ni para la proyección (la composición sale del ISAK).
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { addDays, fmt, fmtDelta, nowTimeAR, shortDate, todayISO, toNum } from "@/lib/format";
import { dailyWeights } from "@/lib/nutrition";
import Link from "next/link";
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
    .select("id, measured_on, measured_at, created_at, weight_kg, body_fat_pct, muscle_pct, visceral_fat, notes")
    .gte("measured_on", addDays(today, -400))
    .order("measured_on", { ascending: true })
    .order("created_at", { ascending: true });

  const counted = new Set(dailyWeights(data ?? []).map((r) => r.id as string));
  const all = (data ?? []).map((r) => ({
    id: r.id as string,
    date: r.measured_on as string,
    time: (r.measured_at as string | null)?.slice(0, 5) ?? null,
    counts: counted.has(r.id as string),
    value: toNum(r.weight_kg)!,
    fat: toNum(r.body_fat_pct),
    muscle: toNum(r.muscle_pct),
    visceral: toNum(r.visceral_fat),
    notes: r.notes as string | null,
  }));
  const rows = all.filter((r) => r.counts); // un valor por día alimenta el promedio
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
  const chartData = withAvg.filter((r) => r.date >= addDays(today, -days));

  return (
    <>
      <PageHeader title="Cuerpo" subtitle="Pesajes, antropometría, recuperación y actividad" />
      <Tabs items={CUERPO_TABS} active="/cuerpo" />

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Stat label="Peso (prom. 7 días)" value={fmt(avgNow)} unit="kg"
          hint={last ? `Último: ${fmt(last.value)} kg (${shortDate(last.date)})` : "Sin datos"} />
        <Stat label="Cambio en 7 días" value={fmtDelta(avgNow !== null && avg7ago !== null ? avgNow - avg7ago : null) ?? "—"} unit="kg" hint="Del promedio de 7 días" />
        <Stat label="Cambio en 30 días" value={fmtDelta(avgNow !== null && avg30ago !== null ? avgNow - avg30ago : null) ?? "—"} unit="kg" hint="Del promedio de 7 días" />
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
              <Field name="measured_at" label="Hora" type="time" defaultValue={nowTimeAR()} />
              <Field name="weight_kg" label="Peso" unit="kg" required placeholder="72,5" className="col-span-2" />
              <Field name="body_fat_pct" label="% grasa" unit="%" placeholder="17,6" />
              <Field name="muscle_pct" label="% músculo" unit="%" placeholder="38,5" />
              <Field name="visceral_fat" label="Grasa visceral" unit="nivel" placeholder="5" />
              <Field name="notes" label="Nota" type="text" placeholder="ej.: post fondo" />
            </div>
            <p className="mt-3 text-xs text-muted">Pesate al levantarte, después del baño y sin ropa. Si te pesás más de una vez en el día, cuenta el primero de la mañana. Los otros 3 valores de la Omron son opcionales: son una estimación por bioimpedancia y cambian mucho según cuánta agua tengas.</p>
          </ActionForm>
        </Card>
      </div>

      <Card className="mb-6 opacity-70">
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-medium text-muted">Estimación de balanza (ruidosa)</h2>
          <Link href="/cuerpo/antropometria" className="text-xs text-accent hover:underline">La composición real está en ISAK →</Link>
        </div>
        <dl className="grid grid-cols-3 gap-3 text-muted">
          {[{ l: "% grasa", v: fmt(fat.value), u: "%", h: fat.hint }, { l: "% músculo", v: fmt(muscle.value), u: "%", h: muscle.hint },
            { l: "Visceral", v: fmt(visceral.value, 0), u: "nivel", h: visceral.hint }].map((x) => (
            <div key={x.l}>
              <dt className="text-xs uppercase tracking-wide">{x.l}</dt>
              <dd className="text-lg tabular-nums">{x.v}<span className="ml-1 text-xs">{x.u}</span></dd>
              <dd className="text-xs">{x.h}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-muted">La bioimpedancia de la balanza varía con el agua, la comida y la hora: no se usa para sacar conclusiones ni para la proyección.</p>
      </Card>

      <Card title="Registros">
        {rows.length === 0 ? (
          <p className="text-sm text-muted">Todavía no cargaste pesajes.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm tabular-nums">
              <thead className="text-left text-xs text-muted">
                <tr>
                  <th className="py-2 pr-4 font-normal">Fecha</th>
                  <th className="py-2 pr-4 font-normal">Hora</th>
                  <th className="py-2 pr-4 text-right font-normal">Peso (kg)</th>
                  <th className="py-2 pr-4 text-right font-normal">Prom. 7d</th>
                  <th className="py-2 pr-4 text-right font-normal text-muted/70">% grasa*</th>
                  <th className="py-2 pr-4 text-right font-normal text-muted/70">% músc.*</th>
                  <th className="py-2 pr-4 text-right font-normal text-muted/70">Visc.*</th>
                  <th className="py-2 pr-4 font-normal">Nota</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {[...all].reverse().slice(0, 60).map((r) => (
                  <tr key={r.id} className={`border-t border-line ${r.counts ? "" : "text-muted"}`}>
                    <td className="py-2 pr-4">{shortDate(r.date)}</td>
                    <td className="py-2 pr-4">{r.time ?? "—"}</td>
                    <td className="py-2 pr-4 text-right font-medium" title={r.counts ? undefined : "No cuenta: no es el primer pesaje del día"}>
                      {fmt(r.value)}{!r.counts && <span className="ml-1 text-xs font-normal">(no cuenta)</span>}
                    </td>
                    <td className="py-2 pr-4 text-right text-muted">{fmt(withAvg.find((x) => x.id === r.id)?.avg ?? null)}</td>
                    <td className="py-2 pr-4 text-right text-muted/70">{fmt(r.fat)}</td>
                    <td className="py-2 pr-4 text-right text-muted/70">{fmt(r.muscle)}</td>
                    <td className="py-2 pr-4 text-right text-muted/70">{fmt(r.visceral, 0)}</td>
                    <td className="py-2 pr-4 text-muted">{r.notes}</td>
                    <td className="py-1 text-right"><DeleteButton action={deleteWeighIn} id={r.id} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-muted">* Estimación de la balanza (ruidosa).</p>
          </div>
        )}
      </Card>
    </>
  );
}
