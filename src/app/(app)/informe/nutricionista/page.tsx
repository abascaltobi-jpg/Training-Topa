// Informe para la nutricionista: una página de solo lectura, pensada para imprimir o guardar en PDF.
// Peso (tendencia), antropometrías con Δ, promedios 7/30 contra el objetivo, adherencia a proteína,
// balance energético promedio y notas.
import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { addDays, fmt, fmtDelta, foodDayISO, longDate, shortDate, todayISO, toNum } from "@/lib/format";
import { dailyWeights, nutritionContext } from "@/lib/nutrition";
import { loadPlan } from "@/lib/plan";
import { averages, energyBalance, proteinAdherence, PROTEIN_OK, totalsByDay } from "@/lib/nutritionStats";
import { derive, toStudy, waistSuspect } from "@/lib/isak";
import { avgDelta, withAvg } from "@/lib/weightAvg";
import { weekStart } from "@/lib/training";
import { WeightTrend } from "@/components/WeightTrend";
import { NutritionAverages, ProteinAdherence } from "@/components/NutritionStats";
import { PrintButton } from "@/components/PrintButton";
import { ActionForm } from "@/components/forms";
import { Card, PageHeader } from "@/components/ui";
import { saveShareNotes } from "../../actions";

export const metadata: Metadata = { title: "Informe para nutricionista" };

export default async function NutricionistaPage() {
  const supabase = await createClient();
  const today = todayISO();
  const foodDay = foodDayISO();
  const [{ data: w }, { data: a }, { data: ms }, { data: gd }, { data: np }, plan] = await Promise.all([
    supabase.from("weigh_ins").select("id, measured_on, measured_at, created_at, weight_kg").gte("measured_on", addDays(today, -120)).order("measured_on"),
    supabase.from("anthropometry").select("*").order("measured_on", { ascending: false }).limit(3),
    supabase.from("meals").select("eaten_on, kcal, protein_g, carbs_g, fat_g").gte("eaten_on", addDays(foodDay, -30)),
    supabase.from("garmin_daily").select("day, kcal_total").gte("day", addDays(foodDay, -35)).not("kcal_total", "is", null),
    supabase.from("nutrition_plan").select("kcal_train, kcal_rest, protein_g_per_kg, fat_g, target_weight_kg, share_notes").maybeSingle(),
    loadPlan(supabase),
  ]);
  const nut = await nutritionContext(supabase, today, plan.week);

  // Peso
  const raw = dailyWeights(w ?? []).map((r) => ({ date: r.measured_on as string, value: toNum(r.weight_kg)! }));
  const wa = withAvg(raw);
  const d7 = avgDelta(wa, 7), d30 = avgDelta(wa, 30);
  const weekly = [...new Set(raw.map((r) => weekStart(r.date)))].sort().reverse().slice(0, 8).map((ws) => {
    const xs = raw.filter((r) => weekStart(r.date) === ws);
    return { start: ws, n: xs.length, avg: xs.reduce((s, r) => s + r.value, 0) / xs.length };
  });

  // Antropometría (de la más vieja a la más nueva de las últimas 3)
  const studies = [...(a ?? [])].reverse().map((r) => ({ date: r.measured_on as string, s: toStudy(r), d: derive(toStudy(r)) }));
  const lastS = studies.at(-1), prevS = studies.at(-2);
  const waistFlag = !!lastS && !!prevS && waistSuspect(lastS.s, prevS.s);
  const ISAK_ROWS: { label: string; get: (x: (typeof studies)[number]) => number | null; dec: number; strong?: boolean; waist?: boolean; down?: boolean }[] = [
    { label: "Peso (kg)", get: (x) => x.s.weight_kg, dec: 1 },
    { label: "Suma de 6 pliegues (mm)", get: (x) => x.d.sum6, dec: 1, strong: true, down: true },
    { label: "Masa grasa (kg)", get: (x) => x.s.fat_mass_kg, dec: 2, down: true },
    { label: "Masa grasa (%)", get: (x) => x.d.fatPct, dec: 1, down: true },
    { label: "Tejido muscular (kg)", get: (x) => x.s.muscle_tissue_kg, dec: 2 },
    { label: "Tejido muscular (%)", get: (x) => x.d.musclePct, dec: 1 },
    { label: "Cintura (cm)", get: (x) => x.s.g_waist, dec: 1, waist: true },
    { label: "Cadera (cm)", get: (x) => x.s.g_hip, dec: 1 },
    { label: "Brazo flexionado (cm)", get: (x) => x.s.g_arm_flexed, dec: 1 },
  ];

  // Nutrición (días cerrados)
  const totals = totalsByDay((ms ?? []).map((m) => ({ date: m.eaten_on as string, kcal: toNum(m.kcal), f: toNum(m.fat_g), c: toNum(m.carbs_g), p: toNum(m.protein_g) })));
  const targetOf = (d: string) => nut.forDate(d);
  const avg7 = averages(totals, targetOf, foodDay, 7), avg30 = averages(totals, targetOf, foodDay, 30);
  const prot = proteinAdherence(totals, (d) => targetOf(d).p, foodDay, 30);
  const burn = new Map((gd ?? []).map((g) => [g.day as string, toNum(g.kcal_total)!]));
  const bal = energyBalance(totals, burn, foodDay, 28);
  const balAvg = bal.days.length ? bal.days.reduce((s, d) => s + d.diff, 0) / bal.days.length : null;
  const weight = nut.weight;

  return (
    <>
      <div className="print:hidden">
        <Link href="/informe" className="text-xs text-accent hover:underline">← Informe semanal</Link>
      </div>
      <PageHeader title="Informe para nutricionista" subtitle={`Generado el ${longDate(today)} · últimos 30 días`} action={<PrintButton />} />

      <div className="mb-3 grid gap-3 lg:grid-cols-2 print:block print:space-y-3">
        <Card title="Objetivo actual">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm tabular-nums">
            <div><dt className="text-xs text-muted">Día de entreno</dt><dd>{fmt(toNum(np?.kcal_train) ?? nut.plan.kcalTrain, 0)} kcal</dd></div>
            <div><dt className="text-xs text-muted">Día de descanso</dt><dd>{fmt(toNum(np?.kcal_rest) ?? nut.plan.kcalRest, 0)} kcal</dd></div>
            <div><dt className="text-xs text-muted">Grasas</dt><dd>{fmt(nut.plan.fatG, 0)} g (piso)</dd></div>
            <div><dt className="text-xs text-muted">Proteínas</dt><dd>{fmt(nut.plan.protPerKg, 1)} g/kg{weight ? ` · ${fmt(nut.plan.protPerKg * weight, 0)} g` : ""}</dd></div>
            <div className="col-span-2"><dt className="text-xs text-muted">Carbos</dt><dd>completan las calorías del día</dd></div>
            {toNum(np?.target_weight_kg) != null && <div className="col-span-2"><dt className="text-xs text-muted">Peso meta</dt><dd>{fmt(toNum(np?.target_weight_kg), 1)} kg</dd></div>}
          </dl>
        </Card>
        <Card title="Peso (balanza, un pesaje por día en ayunas)">
          <p className="mb-2 text-sm tabular-nums">
            Media 7 días: <span className="font-medium">{d7.cur != null ? `${fmt(d7.cur, 1)} kg` : "—"}</span>
            <span className="text-muted"> · Δ 7 d: {fmtDelta(d7.delta) ?? "sin datos"} · Δ 30 d: {fmtDelta(d30.delta) ?? "sin datos"}</span>
          </p>
          <table className="w-full text-sm tabular-nums">
            <thead className="text-left text-xs text-muted"><tr><th className="py-1 font-normal">Semana del</th><th className="text-right font-normal">Pesajes</th><th className="text-right font-normal">Promedio</th></tr></thead>
            <tbody className="divide-y divide-line">
              {weekly.length === 0 ? <tr><td colSpan={3} className="py-2 text-muted">Sin pesajes.</td></tr> : weekly.map((x) => (
                <tr key={x.start}><td className="py-1">{shortDate(x.start)}</td><td className="text-right">{x.n}</td><td className="text-right">{fmt(x.avg, 1)} kg</td></tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>

      <Card title="Tendencia de peso" className="mb-3 break-inside-avoid">
        <WeightTrend raw={raw} goalDown target={toNum(np?.target_weight_kg)} />
      </Card>

      <Card title="Antropometría ISAK" className="mb-3 break-inside-avoid">
        {studies.length === 0 ? <p className="text-sm text-muted">Sin estudios cargados.</p> : (
          <>
            <table className="w-full text-sm tabular-nums">
              <thead className="text-xs text-muted">
                <tr>
                  <th className="py-1 text-left font-normal" />
                  {studies.map((x) => <th key={x.date} className="py-1 text-right font-normal">{shortDate(x.date)}</th>)}
                  {prevS && <th className="py-1 text-right font-normal">Δ último</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {ISAK_ROWS.map((r) => {
                  const a1 = lastS ? r.get(lastS) : null, b1 = prevS ? r.get(prevS) : null;
                  const dl = a1 != null && b1 != null ? a1 - b1 : null;
                  return (
                    <tr key={r.label} className={r.strong ? "font-medium" : ""}>
                      <th scope="row" className="py-1.5 text-left font-normal">{r.label}</th>
                      {studies.map((x) => <td key={x.date} className="text-right">{fmt(r.get(x), r.dec)}</td>)}
                      {prevS && (
                        <td className={`text-right ${r.waist && waistFlag ? "text-muted" : dl != null && r.down && dl < 0 ? "text-good" : ""}`}>
                          {r.waist && waistFlag ? <span className="text-xs">⚑ revisar medición</span> : fmtDelta(dl, r.dec) ?? "—"}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {waistFlag && <p className="mt-2 text-xs text-muted">⚑ La cintura cambió {fmtDelta(lastS!.s.g_waist! - prevS!.s.g_waist!)} cm sin que acompañen los pliegues ni el peso: probablemente sea un tema de la medición.</p>}
            <p className="mt-1 text-xs text-muted">% = kg ÷ peso × 100, con las mismas fórmulas del informe ISAK.</p>
          </>
        )}
      </Card>

      <div className="mb-3 grid gap-3 lg:grid-cols-2 print:block print:space-y-3">
        <Card title="Promedios vs objetivo" className="break-inside-avoid"><NutritionAverages rows={[avg7, avg30]} /></Card>
        <Card title="Proteína · adherencia (30 días)" className="break-inside-avoid"><ProteinAdherence a={prot} okPct={PROTEIN_OK} /></Card>
      </div>

      <Card title="Balance energético (comido − gasto de Garmin)" className="mb-3 break-inside-avoid">
        {balAvg == null ? <p className="text-sm text-muted">Faltan días con comidas y gasto del reloj cargados.</p> : (
          <>
            <p className="mb-2 text-sm tabular-nums">
              Promedio de {bal.days.length} días completos:{" "}
              <span className={`font-medium ${balAvg < 0 ? "text-good" : "text-warn"}`}>{balAvg < 0 ? "déficit" : "superávit"} de {fmt(Math.abs(balAvg), 0)} kcal/día</span>
            </p>
            <ul className="grid gap-1 text-sm tabular-nums sm:grid-cols-2">
              {bal.weekly.map((x) => (
                <li key={x.start}>Semana del {shortDate(x.start)}: {x.avg < 0 ? "−" : "+"}{fmt(Math.abs(x.avg), 0)} kcal/día <span className="text-muted">({x.days} días)</span></li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted">El gasto es la estimación del reloj (basal + actividad): sirve para la tendencia, no para un día puntual.</p>
          </>
        )}
      </Card>

      <Card title="Notas" className="mb-6 break-inside-avoid">
        {np?.share_notes ? <p className="whitespace-pre-wrap text-sm">{np.share_notes}</p> : <p className="text-sm text-muted print:hidden">Sin notas. Escribí abajo lo que quieras contarle (hambre, cambios, dudas).</p>}
        <div className="mt-3 print:hidden">
          <ActionForm action={saveShareNotes} submitLabel="Guardar notas" resetOnSuccess={false}>
            <textarea name="share_notes" rows={4} maxLength={2000} defaultValue={np?.share_notes ?? ""} className="input" placeholder="ej.: esta semana tuve más hambre a la noche; ¿puedo pasar carbos a la cena?" />
          </ActionForm>
        </div>
      </Card>
    </>
  );
}
