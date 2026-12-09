// Cuerpo → Antropometría: estudios con pliegues, perímetros y composición corporal.
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { fmt, fmtDelta, shortDate, todayISO, toNum } from "@/lib/format";
import { addAnthropometry, deleteAnthropometry } from "../../actions";
import { ActionForm, DeleteButton, Field } from "@/components/forms";
import { TrendChart, type Point } from "@/components/TrendChart";
import { CUERPO_TABS, Tabs } from "@/components/Tabs";
import { Card, PageHeader, Stat } from "@/components/ui";

export const metadata: Metadata = { title: "Antropometría" };

const SKINFOLDS = [
  ["sf_triceps", "Tríceps"], ["sf_subscapular", "Subescapular"], ["sf_biceps", "Bíceps"],
  ["sf_iliac_crest", "Cresta ilíaca"], ["sf_supraspinale", "Supraespinal"], ["sf_abdominal", "Abdominal"],
  ["sf_thigh", "Muslo frontal"], ["sf_calf", "Pantorrilla medial"],
] as const;
const GIRTHS = [
  ["g_arm_relaxed", "Brazo relajado"], ["g_arm_flexed", "Brazo flexionado"], ["g_waist", "Cintura"],
  ["g_hip", "Cadera"], ["g_thigh", "Muslo medio"], ["g_calf", "Pantorrilla"],
] as const;
const RESULTS = [
  ["body_fat_pct", "% grasa", "%"], ["muscle_mass_kg", "Masa muscular", "kg"],
  ["adipose_mass_kg", "Masa adiposa", "kg"], ["bone_mass_kg", "Masa ósea", "kg"],
] as const;

type Row = Record<string, number | null> & { id: string; date: string; evaluator: string | null; notes: string | null };

export default async function AntropometriaPage() {
  const supabase = await createClient();
  const { data } = await supabase.from("anthropometry").select("*").order("measured_on", { ascending: true });

  const rows: Row[] = (data ?? []).map((r) => {
    const out: Row = { id: r.id, date: r.measured_on, evaluator: r.evaluator, notes: r.notes };
    for (const [k, v] of Object.entries(r)) {
      if (!["id", "user_id", "measured_on", "evaluator", "notes", "created_at"].includes(k)) out[k] = toNum(v);
    }
    return out;
  });
  const series = (key: string): Point[] =>
    rows.filter((r) => r[key] !== null).map((r) => ({ date: r.date, value: r[key] as number }));
  const lastTwo = (key: string) => {
    const s = series(key);
    const a = s.at(-1)?.value ?? null;
    const b = s.at(-2)?.value ?? null;
    return { value: a, delta: a !== null && b !== null ? a - b : null };
  };
  const sum6 = lastTwo("sum_6_skinfolds");
  const fat = lastTwo("body_fat_pct");
  const muscle = lastTwo("muscle_mass_kg");
  const waist = lastTwo("g_waist");
  const vsPrev = (d: number | null) => (d === null ? "Sin estudio anterior" : `${fmtDelta(d)} vs. estudio anterior`);

  return (
    <>
      <PageHeader title="Cuerpo" subtitle="Pesajes, antropometría y recuperación" />
      <Tabs items={CUERPO_TABS} active="/cuerpo/antropometria" />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Suma 6 pliegues" value={fmt(sum6.value)} unit="mm" hint={vsPrev(sum6.delta)} />
        <Stat label="% grasa" value={fmt(fat.value)} unit="%" hint={vsPrev(fat.delta)} />
        <Stat label="Masa muscular" value={fmt(muscle.value)} unit="kg" hint={vsPrev(muscle.delta)} />
        <Stat label="Cintura" value={fmt(waist.value)} unit="cm" hint={vsPrev(waist.delta)} />
      </div>

      <div className="mb-6 grid gap-3 lg:grid-cols-3">
        <Card title="Suma de 6 pliegues (mm)"><TrendChart data={series("sum_6_skinfolds")} unit="mm" height={180} /></Card>
        <Card title="% grasa"><TrendChart data={series("body_fat_pct")} unit="%" height={180} /></Card>
        <Card title="Masa muscular (kg)"><TrendChart data={series("muscle_mass_kg")} unit="kg" height={180} /></Card>
      </div>

      <Card title="Cargar estudio" className="mb-6">
        <p className="mb-4 text-xs text-muted">
          Copiá los valores del informe de tu antropometrista. Todo es opcional salvo la fecha: cargá lo que tengas.
          La suma de 6 pliegues (tríceps, subescapular, supraespinal, abdominal, muslo y pantorrilla) se calcula sola.
        </p>
        <ActionForm action={addAnthropometry} submitLabel="Guardar estudio">
          <fieldset className="mb-5">
            <legend className="mb-2 text-sm font-medium">Datos generales</legend>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Field name="measured_on" label="Fecha" type="date" defaultValue={todayISO()} required />
              <Field name="evaluator" label="Evaluador" type="text" placeholder="Nombre" />
              <Field name="weight_kg" label="Peso" unit="kg" />
              <Field name="height_cm" label="Talla" unit="cm" />
            </div>
          </fieldset>
          <fieldset className="mb-5">
            <legend className="mb-2 text-sm font-medium">Pliegues cutáneos (mm)</legend>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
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
            <legend className="mb-2 text-sm font-medium">Resultados del informe</legend>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {RESULTS.map(([k, l, u]) => <Field key={k} name={k} label={l} unit={u} />)}
              <Field name="notes" label="Notas" type="text" className="col-span-2 md:col-span-4" placeholder="Método usado, observaciones…" />
            </div>
          </fieldset>
        </ActionForm>
      </Card>

      <Card title="Historial de estudios">
        {rows.length === 0 ? (
          <p className="text-sm text-muted">Todavía no cargaste estudios.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full whitespace-nowrap text-sm tabular-nums">
              <thead className="text-xs text-muted">
                <tr className="text-left">
                  <th className="sticky left-0 bg-panel py-2 pr-4 font-normal">Medida</th>
                  {[...rows].reverse().map((r) => (
                    <th key={r.id} className="py-2 pr-4 text-right font-normal">
                      <div className="text-foreground">{shortDate(r.date)}</div>
                      {r.evaluator && <div>{r.evaluator}</div>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[
                  ["weight_kg", "Peso (kg)"], ["height_cm", "Talla (cm)"],
                  ...SKINFOLDS.map(([k, l]) => [k, `${l} (mm)`]),
                  ["sum_6_skinfolds", "Suma 6 pliegues (mm)"],
                  ...GIRTHS.map(([k, l]) => [k, `${l} (cm)`]),
                  ...RESULTS.map(([k, l, u]) => [k, `${l} (${u})`]),
                ].map(([k, l]) => (
                  <tr key={k} className="border-t border-line">
                    <td className={`sticky left-0 bg-panel py-1.5 pr-4 ${k === "sum_6_skinfolds" ? "font-medium" : "text-muted"}`}>{l}</td>
                    {[...rows].reverse().map((r) => (
                      <td key={r.id} className={`py-1.5 pr-4 text-right ${k === "sum_6_skinfolds" ? "font-medium" : ""}`}>{fmt(r[k])}</td>
                    ))}
                  </tr>
                ))}
                <tr className="border-t border-line">
                  <td className="sticky left-0 bg-panel" />
                  {[...rows].reverse().map((r) => (
                    <td key={r.id} className="py-1 text-right"><div className="flex justify-end"><DeleteButton action={deleteAnthropometry} id={r.id} /></div></td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
