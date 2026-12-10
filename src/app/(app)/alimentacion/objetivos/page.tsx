// Alimentación → Objetivos: calorías por TIPO de día (entreno / descanso) y cómo se reparten los macros.
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { fmt, todayISO } from "@/lib/format";
import { DAY_KINDS, loadPlan } from "@/lib/plan";
import { WEEKDAYS } from "@/lib/types";
import { nutritionContext, targetFor } from "@/lib/nutrition";
import { saveNutritionPlan } from "../../actions";
import { ActionForm, Field } from "@/components/forms";
import { ALIMENTACION_TABS, Tabs } from "@/components/Tabs";
import { Card, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Objetivos de alimentación" };

const dec = (n: number) => String(n).replace(".", ",");

export default async function ObjetivosAlimentacionPage() {
  const supabase = await createClient();
  const plan = await loadPlan(supabase);
  const nut = await nutritionContext(supabase, todayISO(), plan.week);
  const np = nut.plan;
  const train = targetFor(np, "entreno", nut.weight);
  const rest = targetFor(np, "descanso", nut.weight);

  return (
    <>
      <PageHeader title="Alimentación" subtitle="Comidas, calorías y macronutrientes" />
      <Tabs items={ALIMENTACION_TABS} active="/alimentacion/objetivos" />

      <div className="mb-3 grid gap-3 md:grid-cols-2">
        {[train, rest].map((t) => (
          <Card key={t.kind} title={t.kind === "entreno" ? "Día de entreno (gimnasio, cardio u otro)" : "Día de descanso"}>
            <p className="text-3xl font-semibold tabular-nums">{fmt(t.kcal, 0)} <span className="text-base font-normal text-muted">kcal</span></p>
            <p className="mt-2 flex flex-wrap gap-x-4 text-sm tabular-nums">
              <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full" style={{ background: "var(--fat)" }} />G {t.f} g</span>
              <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full" style={{ background: "var(--carbs)" }} />C {t.c} g</span>
              <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full" style={{ background: "var(--prot)" }} />P {t.p} g</span>
            </p>
          </Card>
        ))}
      </div>

      <Card title="Cómo se arma" className="mb-3">
        <ul className="space-y-1 text-sm text-muted">
          <li>• El tipo de día sale de tu semana tipo del <a href="/calendario" className="text-accent hover:underline">Calendario</a>: si dice descanso, toca el objetivo de descanso; cualquier otra cosa es día de entreno.</li>
          <li>• Proteínas = {dec(np.protPerKg)} g por kg de tu peso actual{nut.weight ? ` (${fmt(nut.weight)} kg, promedio de la última semana)` : " (sin pesajes: se usan 70 kg)"}.</li>
          <li>• Grasas = {np.fatG} g fijos, nunca menos de {dec(np.fatMinPerKg)} g por kg.</li>
          <li>• Los carbohidratos completan las calorías que faltan: suben los días de entreno y bajan los de descanso.</li>
        </ul>
        <p className="mt-3 text-xs text-muted">
          Tu semana: {WEEKDAYS.map(({ weekday, label }) => {
            const d = plan.week[weekday];
            return `${label.slice(0, 3)} ${d?.kind === "descanso" ? "descanso" : d ? DAY_KINDS[d.kind].toLowerCase() : "sin plan (entreno)"}`;
          }).join(" · ")}
        </p>
      </Card>

      <Card title="Cambiar los números">
        <ActionForm action={saveNutritionPlan} submitLabel="Guardar" resetOnSuccess={false}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <Field name="kcal_train" label="Calorías día de entreno" unit="kcal" required defaultValue={String(np.kcalTrain)} />
            <Field name="kcal_rest" label="Calorías día de descanso" unit="kcal" required defaultValue={String(np.kcalRest)} />
            <Field name="protein_g_per_kg" label="Proteínas" unit="g/kg" required defaultValue={dec(np.protPerKg)} />
            <Field name="fat_g" label="Grasas" unit="g" required defaultValue={String(np.fatG)} />
            <Field name="fat_min_g_per_kg" label="Piso de grasas" unit="g/kg" required defaultValue={dec(np.fatMinPerKg)} />
          </div>
        </ActionForm>
      </Card>
    </>
  );
}
