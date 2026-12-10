// Alimentación → Objetivos por día: calorías y macros que te tocan según el día de la semana.
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { toNum } from "@/lib/format";
import { WEEKDAYS } from "@/lib/types";
import { saveNutritionTargets } from "../../actions";
import { ActionForm, Field } from "@/components/forms";
import { ALIMENTACION_TABS, Tabs } from "@/components/Tabs";
import { Card, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Objetivos de alimentación" };

const str = (v: unknown) => (toNum(v) === null ? undefined : String(toNum(v)).replace(".", ","));

export default async function ObjetivosAlimentacionPage() {
  const supabase = await createClient();
  const { data } = await supabase.from("nutrition_targets").select("*");
  const byDay = new Map((data ?? []).map((r) => [r.weekday as number, r]));

  return (
    <>
      <PageHeader title="Alimentación" subtitle="Comidas, calorías y macronutrientes" />
      <Tabs items={ALIMENTACION_TABS} active="/alimentacion/objetivos" />

      <Card>
        <p className="mb-5 text-sm text-muted">
          Cargá lo que te indicó tu nutricionista para cada día de la semana. Ponele un nombre al día si te sirve
          (por ejemplo &quot;Fondo largo&quot;, &quot;Pasadas&quot;, &quot;Descanso&quot;). Los días que dejes vacíos no tienen objetivo.
        </p>
        <ActionForm action={saveNutritionTargets} submitLabel="Guardar objetivos" resetOnSuccess={false}>
          <div className="space-y-4">
            {WEEKDAYS.map(({ weekday: wd, label }) => {
              const r = byDay.get(wd);
              return (
                <fieldset key={wd} className="rounded-lg border border-line p-3">
                  <legend className="px-1 text-sm font-medium">{label}</legend>
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                    <Field name={`label_${wd}`} label="Tipo de día" type="text" placeholder="ej.: Pasadas"
                      defaultValue={r?.day_label ?? undefined} className="col-span-2 md:col-span-1" />
                    <Field name={`kcal_${wd}`} label="Calorías" unit="kcal" defaultValue={str(r?.kcal)} />
                    <Field name={`fat_${wd}`} label="Grasas" unit="g" defaultValue={str(r?.fat_g)} />
                    <Field name={`carbs_${wd}`} label="Carbohidratos" unit="g" defaultValue={str(r?.carbs_g)} />
                    <Field name={`protein_${wd}`} label="Proteínas" unit="g" defaultValue={str(r?.protein_g)} />
                  </div>
                </fieldset>
              );
            })}
          </div>
        </ActionForm>
      </Card>
    </>
  );
}
