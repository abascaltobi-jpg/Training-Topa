// Cuerpo → ISAK: la verdad de la composición corporal. La métrica estrella es la suma de 6 pliegues.
// Comparador entre dos estudios cualesquiera con Δ. Si la cintura cambia y los pliegues no acompañan,
// se marca "revisar medición" y no se cuenta como progreso ni como alerta.
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { fmt, fmtDelta, shortDate, todayISO, toNum } from "@/lib/format";
import { derive, waistSuspect, type Derived, type Study } from "@/lib/isak";
import { addAnthropometry, deleteAnthropometry } from "../../actions";
import { ActionForm, DeleteButton, Field } from "@/components/forms";
import { TrendChart, type Point } from "@/components/TrendChart";
import { CUERPO_TABS, Tabs } from "@/components/Tabs";
import { Card, PageHeader, Stat } from "@/components/ui";

export const metadata: Metadata = { title: "ISAK" };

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
type Line = { label: string; get: (r: Row) => number | null; dec: number; strong?: boolean; ref?: string; waist?: boolean };
type Section = { title: string; lines: Line[] };

const SECTIONS: Section[] = [
  { title: "Medidas básicas", lines: BASIC.map(([k, l, u]) => ({ label: `${l} (${u})`, get: (r) => r[k], dec: 1 })) },
  { title: "Pliegues", lines: [
    ...SKINFOLDS.map(([k, l]) => ({ label: `${l} (mm)`, get: (r: Row) => r[k], dec: 1 })),
    { label: "Sumatorio de 6 pliegues (mm)", get: (r) => r.d.sum6, dec: 1, strong: true },
  ] },
  { title: "Perímetros", lines: GIRTHS.map(([k, l]) => ({ label: `${l} (cm)`, get: (r) => r[k], dec: 1, waist: k === "g_waist" })) },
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
    { label: "Índice cintura cadera", get: (r) => r.d.waistHip, dec: 2, ref: "< 1,00", waist: true },
    { label: "Índice de conicidad", get: (r) => r.d.conicity, dec: 2, ref: "< 1,4", waist: true },
    { label: "Índice cintura talla", get: (r) => r.d.waistHeight, dec: 2, ref: "< 0,50", waist: true },
    { label: "IMC (kg/m²)", get: (r) => r.d.bmi, dec: 1, ref: "18,5–24,9*" },
    { label: "Índice de distribución grasa", get: (r) => r.d.fatDistribution, dec: 2 },
  ] },
];

const NUMERIC_KEYS = [...BASIC.map((b) => b[0]), ...SKINFOLDS.map((s) => s[0]), ...GIRTHS.map((g) => g[0]), ...COMPOSITION.map((c) => c[0])];

export default async function AntropometriaPage(props: PageProps<"/cuerpo/antropometria">) {
  const sp = await props.searchParams;
  const supabase = await createClient();
  const { data } = await supabase.from("anthropometry").select("*").order("measured_on", { ascending: true });

  const rows: Row[] = (data ?? []).map((r) => {
    const s = Object.fromEntries(NUMERIC_KEYS.map((k) => [k, toNum(r[k])])) as Study;
    return { ...s, id: r.id, date: r.measured_on, evaluator: r.evaluator, notes: r.notes, d: derive(s) };
  });
  // Cinturas sospechosas: comparadas con el estudio inmediatamente anterior
  const suspect = new Set(rows.filter((r, i) => waistSuspect(r, rows[i - 1])).map((r) => r.id));
  const flagged = (ln: Line, r: Row) => !!ln.waist && suspect.has(r.id);
  // Comparador: A (más nuevo) contra B. Por defecto, el último contra el anterior.
  const pick = (v: unknown) => rows.find((r) => r.id === v);
  let latest: Row | undefined = pick(sp.a) ?? rows.at(-1);
  let prev: Row | undefined = pick(sp.b) ?? (latest ? rows[rows.indexOf(latest) - 1] : undefined);
  if (latest && prev && prev.date > latest.date) [latest, prev] = [prev, latest];
  if (prev?.id === latest?.id) prev = undefined;
  const waistBad = !!latest && !!prev && (suspect.has(latest.id) || suspect.has(prev.id));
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
      <PageHeader title="Cuerpo" subtitle="Pesajes, antropometría, recuperación y actividad" />
      <Tabs items={CUERPO_TABS} active="/cuerpo/antropometria" />

      {rows.length > 1 && (
        <form className="mb-4 flex flex-wrap items-end gap-2 text-sm" action="/cuerpo/antropometria">
          <label className="block"><span className="mb-1 block text-xs text-muted">Comparar</span>
            <select name="a" defaultValue={latest?.id} className="input">{[...rows].reverse().map((r) => <option key={r.id} value={r.id}>{shortDate(r.date)}</option>)}</select>
          </label>
          <label className="block"><span className="mb-1 block text-xs text-muted">contra</span>
            <select name="b" defaultValue={prev?.id} className="input">{[...rows].reverse().map((r) => <option key={r.id} value={r.id}>{shortDate(r.date)}</option>)}</select>
          </label>
          <button className="btn-ghost text-accent">Comparar</button>
        </form>
      )}

      <div className="mb-3 grid gap-3 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <p className="text-xs uppercase tracking-wide text-muted">★ Suma de 6 pliegues</p>
          <p className="mt-2 text-4xl font-semibold tabular-nums">{fmt(latest?.d.sum6)}<span className="ml-1 text-base font-normal text-muted">mm</span></p>
          {latest && prev && latest.d.sum6 !== null && prev.d.sum6 !== null && (
            <p className={`mt-1 text-sm tabular-nums ${latest.d.sum6 < prev.d.sum6 ? "text-good" : latest.d.sum6 > prev.d.sum6 ? "text-warn" : "text-muted"}`}>
              {fmtDelta(latest.d.sum6 - prev.d.sum6)} mm vs. {shortDate(prev.date)}
            </p>
          )}
          <p className="mt-2 text-xs text-muted">La medida más confiable de cuánta grasa tenés: es directa (no depende de fórmulas ni del agua). Menos = menos grasa.</p>
        </Card>
        <Card title="Suma de 6 pliegues por estudio (mm)" className="lg:col-span-2">
          <TrendChart data={series((r) => r.d.sum6)} unit="mm" height={180} pointLabel="Cada estudio" />
        </Card>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Peso" value={fmt(latest?.weight_kg)} unit="kg" hint={delta((r) => r.weight_kg)} />
        <Stat label="Masa grasa" value={fmt(latest?.fat_mass_kg, 2)} unit="kg"
          hint={latest?.d.fatPct != null ? `${fmt(latest.d.fatPct)} % · ${delta((r) => r.fat_mass_kg, 2)}` : delta((r) => r.fat_mass_kg, 2)} />
        <Stat label="Tejido adiposo (Kerr)" value={fmt(latest?.adipose_tissue_kg, 2)} unit="kg"
          hint={latest?.d.adiposePct != null ? `${fmt(latest.d.adiposePct)} % · ${delta((r) => r.adipose_tissue_kg, 2)}` : delta((r) => r.adipose_tissue_kg, 2)} />
        <Stat label="Masa muscular" value={fmt(latest?.muscle_tissue_kg, 2)} unit="kg"
          hint={latest?.d.musclePct != null ? `${fmt(latest.d.musclePct)} % · ${delta((r) => r.muscle_tissue_kg, 2)}` : delta((r) => r.muscle_tissue_kg, 2)} />
      </div>

      {waistBad && (
        <p className="mb-6 rounded-lg bg-foreground/5 px-3 py-2 text-sm text-muted">
          <span aria-hidden>⚑ </span>Cintura: revisar medición. Cambió {fmtDelta(latest!.g_waist !== null && prev!.g_waist !== null ? latest!.g_waist - prev!.g_waist : null)} cm
          pero los pliegues no acompañan, así que probablemente sea un tema de cómo se midió. No se cuenta como progreso ni como alerta.
        </p>
      )}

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
                  {prev && latest && <th className="py-2 pr-4 text-right font-normal">Δ {shortDate(prev.date)} → {shortDate(latest.date)}</th>}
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
                        {cols.map((r) => (
                          <td key={r.id} className={`py-1.5 pr-4 text-right ${flagged(ln, r) ? "text-muted" : ln.strong || r.id === latest?.id ? "font-medium" : "text-muted"}`}
                            title={flagged(ln, r) ? "Revisar medición: la cintura cambió y los pliegues no acompañan" : undefined}>
                            {fmt(ln.get(r), ln.dec)}{flagged(ln, r) && <span className="ml-1 text-xs">⚑</span>}
                          </td>
                        ))}
                        {prev && latest && (
                          <td className="py-1.5 pr-4 text-right text-muted">
                            {ln.waist && waistBad ? <span className="text-xs">revisar medición</span> : a !== null && b !== null ? fmtDelta(a - b, ln.dec) : "—"}
                          </td>
                        )}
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
              Los porcentajes y los índices se calculan solos a partir de las medidas, con las mismas fórmulas del informe ISAK
              (% = kg ÷ peso × 100). ⚑ = cintura para revisar: cambió mucho sin que cambien los pliegues.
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
