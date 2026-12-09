// Cuerpo → Antropometría: estudios ISAK con el mismo formato que el informe ISAKMetry.
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { fmt, fmtDelta, shortDate, todayISO, toNum } from "@/lib/format";
import { derive, type Derived, type Study } from "@/lib/isak";
import { addAnthropometry, deleteAnthropometry } from "../../actions";
import { ActionForm, DeleteButton, Field } from "@/components/forms";
import { TrendChart, type Point } from "@/components/TrendChart";
import { CUERPO_TABS, Tabs } from "@/components/Tabs";
import { Card, PageHeader, Stat } from "@/components/ui";

export const metadata: Metadata = { title: "Antropometría" };

// Nombres iguales a los del informe de tu antropometrista
const BASIC = [["weight_kg", "Masa corporal", "kg"], ["height_cm", "Talla", "cm"]] as const;
const SKINFOLDS = [
  ["sf_triceps", "Tríceps"], ["sf_subscapular", "Subescapular"], ["sf_supraspinale", "Supraespinal"],
  ["sf_abdominal", "Abdominal"], ["sf_thigh", "Muslo"], ["sf_calf", "Pierna"],
] as const;
const GIRTHS = [
  ["g_arm_relaxed", "Brazo relajado"], ["g_arm_flexed", "Brazo flexionado y contraído"], ["g_waist", "Cintura"],
  ["g_hip", "Caderas"], ["g_thigh", "Muslo medio"], ["g_calf", "Pierna"],
] as const;
const COMPOSITION = [
  ["fat_mass_kg", "Masa grasa (Faulkner)"], ["fat_free_mass_kg", "Masa libre de grasa"],
  ["adipose_tissue_kg", "Tejido adiposo (Kerr)"], ["muscle_tissue_kg", "Tejido muscular (Lee)"],
] as const;

type Row = Study & { id: string; date: string; evaluator: string | null; notes: string | null; d: Derived };
type Line = { label: string; get: (r: Row) => number | null; dec: number; strong?: boolean; ref?: string };
type Section = { title: string; lines: Line[] };

const SECTIONS: Section[] = [
  { title: "Medidas básicas", lines: BASIC.map(([k, l, u]) => ({ label: `${l} (${u})`, get: (r) => r[k], dec: 1 })) },
  { title: "Pliegues", lines: [
    ...SKINFOLDS.map(([k, l]) => ({ label: `${l} (mm)`, get: (r: Row) => r[k], dec: 1 })),
    { label: "Sumatorio de 6 pliegues (mm)", get: (r) => r.d.sum6, dec: 1, strong: true },
  ] },
  { title: "Perímetros", lines: GIRTHS.map(([k, l]) => ({ label: `${l} (cm)`, get: (r) => r[k], dec: 1 })) },
  { title: "Composición corporal", lines: [
    { label: "Masa grasa (kg)", get: (r) => r.fat_mass_kg, dec: 2 },
    { label: "Masa grasa (%)", get: (r) => r.d.fatPct, dec: 2 },
    { label: "Masa libre de grasa (kg)", get: (r) => r.fat_free_mass_kg, dec: 2 },
    { label: "Tejido adiposo (kg)", get: (r) => r.adipose_tissue_kg, dec: 2 },
    { label: "Tejido adiposo (%)", get: (r) => r.d.adiposePct, dec: 2 },
    { label: "Tejido muscular (kg)", get: (r) => r.muscle_tissue_kg, dec: 2, strong: true },
    { label: "Tejido muscular (%)", get: (r) => r.d.musclePct, dec: 2 },
    { label: "Otros tejidos (%)", get: (r) => r.d.otherTissuePct, dec: 2 },
    { label: "Índice adiposo muscular", get: (r) => r.d.adiposeMuscleIndex, dec: 2, strong: true },
  ] },
  { title: "Muscularidad", lines: [
    { label: "Brazo corregido (cm)", get: (r) => r.d.armCorrected, dec: 2 },
    { label: "Muslo corregido (cm)", get: (r) => r.d.thighCorrected, dec: 2 },
    { label: "Pierna corregida (cm)", get: (r) => r.d.calfCorrected, dec: 2 },
    { label: "Brazo flexionado − relajado (cm)", get: (r) => r.d.armFlexedMinusRelaxed, dec: 1 },
  ] },
  { title: "Índices de salud", lines: [
    { label: "Índice cintura cadera", get: (r) => r.d.waistHip, dec: 2, ref: "< 1,00" },
    { label: "Índice de conicidad", get: (r) => r.d.conicity, dec: 2, ref: "< 1,4" },
    { label: "Índice cintura talla", get: (r) => r.d.waistHeight, dec: 2, ref: "< 0,50" },
    { label: "IMC (kg/m²)", get: (r) => r.d.bmi, dec: 1, ref: "18,5–24,9*" },
    { label: "Índice de distribución grasa", get: (r) => r.d.fatDistribution, dec: 2 },
  ] },
];

const NUMERIC_KEYS = [...BASIC.map((b) => b[0]), ...SKINFOLDS.map((s) => s[0]), ...GIRTHS.map((g) => g[0]), ...COMPOSITION.map((c) => c[0])];

export default async function AntropometriaPage() {
  const supabase = await createClient();
  const { data } = await supabase.from("anthropometry").select("*").order("measured_on", { ascending: true });

  const rows: Row[] = (data ?? []).map((r) => {
    const s = Object.fromEntries(NUMERIC_KEYS.map((k) => [k, toNum(r[k])])) as Study;
    return { ...s, id: r.id, date: r.measured_on, evaluator: r.evaluator, notes: r.notes, d: derive(s) };
  });
  const latest = rows.at(-1);
  const prev = rows.at(-2);
  const series = (get: (r: Row) => number | null): Point[] =>
    rows.flatMap((r) => { const v = get(r); return v === null ? [] : [{ date: r.date, value: v }]; });
  const delta = (get: (r: Row) => number | null, dec = 1) => {
    if (!latest || !prev) return "Sin estudio anterior";
    const a = get(latest), b = get(prev);
    return a === null || b === null ? "Sin estudio anterior" : `${fmtDelta(a - b, dec)} vs. ${shortDate(prev.date)}`;
  };
  const cols = [...rows].reverse(); // el más reciente primero, como en el informe

  return (
    <>
      <PageHeader title="Cuerpo" subtitle="Pesajes, antropometría y recuperación" />
      <Tabs items={CUERPO_TABS} active="/cuerpo/antropometria" />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Sumatorio 6 pliegues" value={fmt(latest?.d.sum6)} unit="mm" hint={delta((r) => r.d.sum6)} />
        <Stat label="Tejido muscular" value={fmt(latest?.muscle_tissue_kg, 2)} unit="kg"
          hint={latest?.d.musclePct != null ? `${fmt(latest.d.musclePct)}% · ${delta((r) => r.muscle_tissue_kg, 2)}` : delta((r) => r.muscle_tissue_kg, 2)} />
        <Stat label="Tejido adiposo" value={fmt(latest?.adipose_tissue_kg, 2)} unit="kg"
          hint={latest?.d.adiposePct != null ? `${fmt(latest.d.adiposePct)}% · ${delta((r) => r.adipose_tissue_kg, 2)}` : delta((r) => r.adipose_tissue_kg, 2)} />
        <Stat label="Índice adiposo muscular" value={fmt(latest?.d.adiposeMuscleIndex, 2)}
          hint={`Menor = más eficiente · ${delta((r) => r.d.adiposeMuscleIndex, 2)}`} />
      </div>

      <div className="mb-6 grid gap-3 lg:grid-cols-3">
        <Card title="Sumatorio de 6 pliegues (mm)"><TrendChart data={series((r) => r.d.sum6)} unit="mm" height={180} /></Card>
        <Card title="Tejido muscular (kg)"><TrendChart data={series((r) => r.muscle_tissue_kg)} unit="kg" decimals={2} height={180} /></Card>
        <Card title="Índice adiposo muscular"><TrendChart data={series((r) => r.d.adiposeMuscleIndex)} unit="" decimals={2} height={180} /></Card>
      </div>

      <Card title="Comparativo de estudios" className="mb-6">
        {rows.length === 0 ? (
          <p className="text-sm text-muted">Todavía no cargaste estudios.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full whitespace-nowrap text-sm tabular-nums">
              <thead className="text-xs text-muted">
                <tr>
                  <th className="sticky left-0 bg-panel py-2 pr-4 text-left font-normal" />
                  {cols.map((r, i) => (
                    <th key={r.id} className="py-2 pr-4 text-right font-normal">
                      <span className={i === 0 ? "text-foreground" : ""}>{shortDate(r.date)}</span>
                    </th>
                  ))}
                  {prev && <th className="py-2 pr-4 text-right font-normal">Diferencia</th>}
                  <th className="py-2 text-right font-normal">Rango saludable</th>
                </tr>
              </thead>
              {SECTIONS.map((sec) => (
                <tbody key={sec.title}>
                  <tr><td colSpan={cols.length + 3} className="sticky left-0 bg-panel pb-1 pt-4 text-xs font-semibold uppercase tracking-wide text-accent">{sec.title}</td></tr>
                  {sec.lines.map((ln) => {
                    const a = latest ? ln.get(latest) : null, b = prev ? ln.get(prev) : null;
                    return (
                      <tr key={ln.label} className="border-t border-line">
                        <td className={`sticky left-0 bg-panel py-1.5 pr-4 ${ln.strong ? "font-medium" : "text-muted"}`}>{ln.label}</td>
                        {cols.map((r, i) => (
                          <td key={r.id} className={`py-1.5 pr-4 text-right ${ln.strong || i === 0 ? "font-medium" : "text-muted"}`}>{fmt(ln.get(r), ln.dec)}</td>
                        ))}
                        {prev && <td className="py-1.5 pr-4 text-right text-muted">{a !== null && b !== null ? fmtDelta(a - b, ln.dec) : "—"}</td>}
                        <td className="py-1.5 text-right text-muted">{ln.ref ?? ""}</td>
                      </tr>
                    );
                  })}
                </tbody>
              ))}
              <tbody>
                <tr className="border-t border-line">
                  <td className="sticky left-0 bg-panel py-2 pr-4 text-xs text-muted">Evaluador</td>
                  {cols.map((r) => <td key={r.id} className="py-2 pr-4 text-right text-xs text-muted">{r.evaluator ?? "—"}</td>)}
                  <td colSpan={2} />
                </tr>
                <tr>
                  <td className="sticky left-0 bg-panel" />
                  {cols.map((r) => <td key={r.id} className="py-1 pr-2"><div className="flex justify-end"><DeleteButton action={deleteAnthropometry} id={r.id} /></div></td>)}
                  <td colSpan={2} />
                </tr>
              </tbody>
            </table>
            <p className="mt-3 text-xs text-muted">
              * El IMC no distingue músculo de grasa: en deportistas con mucha masa muscular suele marcar &quot;sobrepeso&quot; sin que lo sea.
              Los porcentajes y los índices se calculan solos a partir de las medidas, con las mismas fórmulas del informe ISAK.
            </p>
          </div>
        )}
      </Card>

      <Card title="Cargar estudio nuevo">
        <p className="mb-4 text-xs text-muted">
          Copiá los valores de la columna &quot;Resultados&quot; del informe, en el mismo orden. Todo es opcional salvo la fecha.
          Los porcentajes, el sumatorio y los índices se calculan solos.
        </p>
        <ActionForm action={addAnthropometry} submitLabel="Guardar estudio">
          <fieldset className="mb-5">
            <legend className="mb-2 text-sm font-medium">Medidas básicas</legend>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Field name="measured_on" label="Fecha" type="date" defaultValue={todayISO()} required />
              <Field name="evaluator" label="Evaluado por" type="text" defaultValue={latest?.evaluator ?? undefined} />
              {BASIC.map(([k, l, u]) => <Field key={k} name={k} label={l} unit={u} />)}
            </div>
          </fieldset>
          <fieldset className="mb-5">
            <legend className="mb-2 text-sm font-medium">Pliegues (mm)</legend>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
              {SKINFOLDS.map(([k, l]) => <Field key={k} name={k} label={l} />)}
            </div>
          </fieldset>
          <fieldset className="mb-5">
            <legend className="mb-2 text-sm font-medium">Perímetros (cm)</legend>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
              {GIRTHS.map(([k, l]) => <Field key={k} name={k} label={l} />)}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Composición corporal (kg)</legend>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {COMPOSITION.map(([k, l]) => <Field key={k} name={k} label={l} unit="kg" />)}
              <Field name="notes" label="Notas" type="text" className="col-span-2 md:col-span-4" placeholder="Observaciones" />
            </div>
          </fieldset>
        </ActionForm>
      </Card>
    </>
  );
}
