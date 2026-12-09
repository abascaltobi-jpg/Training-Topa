// Alimentación: comidas del día, totales y evolución de los últimos 30 días.
import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { addDays, fmt, longDate, todayISO, toNum } from "@/lib/format";
import { MEAL_TYPES, WEEKDAYS } from "@/lib/types";
import { MacroProgress } from "@/components/MacroProgress";
import { ALIMENTACION_TABS, Tabs } from "@/components/Tabs";
import { addMeal, deleteMeal } from "../actions";
import { ActionForm, DeleteButton, Field } from "@/components/forms";
import { TrendChart } from "@/components/TrendChart";
import { Card, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Alimentación" };

type Meal = { id: string; date: string; type: string; description: string; kcal: number | null; p: number | null; c: number | null; f: number | null };
const sum = (ms: Meal[], k: "kcal" | "p" | "c" | "f") => ms.reduce((s, m) => s + (m[k] ?? 0), 0);

export default async function AlimentacionPage(props: PageProps<"/alimentacion">) {
  const sp = await props.searchParams;
  const supabase = await createClient(); // primero la sesión: esto hace que la página se arme al momento de entrar
  const today = todayISO();
  const day = typeof sp.fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.fecha) ? sp.fecha : today;
  const from = addDays(today, -29);

  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
  const [{ data: mealsData }, { data: weightData }, { data: targetData }] = await Promise.all([
    supabase.from("meals")
      .select("id, eaten_on, meal_type, description, kcal, protein_g, carbs_g, fat_g")
      .gte("eaten_on", from < day ? from : day)
      .order("created_at", { ascending: true }),
    supabase.from("weigh_ins").select("weight_kg").order("measured_on", { ascending: false }).limit(1),
    supabase.from("nutrition_targets").select("*").eq("weekday", weekday).maybeSingle(),
  ]);
  const target = targetData
    ? { label: targetData.day_label as string | null, kcal: toNum(targetData.kcal), p: toNum(targetData.protein_g), c: toNum(targetData.carbs_g), f: toNum(targetData.fat_g) }
    : null;
  const hasTarget = target && [target.kcal, target.p, target.c, target.f].some((v) => v !== null);
  const dayName = WEEKDAYS.find((w) => w.weekday === weekday)!.label;

  const meals: Meal[] = (mealsData ?? []).map((m) => ({
    id: m.id, date: m.eaten_on, type: m.meal_type, description: m.description,
    kcal: toNum(m.kcal), p: toNum(m.protein_g), c: toNum(m.carbs_g), f: toNum(m.fat_g),
  }));
  const dayMeals = meals.filter((m) => m.date === day);
  const weight = toNum(weightData?.[0]?.weight_kg);
  const protein = sum(dayMeals, "p");

  // Totales por día de los últimos 30 días (solo días con algo cargado)
  const byDay = new Map<string, Meal[]>();
  for (const m of meals.filter((m) => m.date >= from && m.date <= today)) {
    byDay.set(m.date, [...(byDay.get(m.date) ?? []), m]);
  }
  const days = [...byDay.keys()].sort();
  const kcalSeries = days.map((d) => ({ date: d, value: sum(byDay.get(d)!, "kcal") }));
  const protSeries = days.map((d) => ({ date: d, value: sum(byDay.get(d)!, "p") }));

  return (
    <>
      <PageHeader title="Alimentación" subtitle="Comidas, calorías y macronutrientes" />
      <Tabs items={ALIMENTACION_TABS} active="/alimentacion" />

      <div className="mb-4 flex items-center gap-2">
        <Link href={`/alimentacion?fecha=${addDays(day, -1)}`} className="btn-ghost" aria-label="Día anterior">←</Link>
        <p className="min-w-0 flex-1 text-center font-medium capitalize sm:flex-none">{day === today ? "Hoy" : longDate(day)}</p>
        <Link href={`/alimentacion?fecha=${addDays(day, 1)}`} className="btn-ghost" aria-label="Día siguiente">→</Link>
        {day !== today && <Link href="/alimentacion" className="btn-ghost text-accent">Ir a hoy</Link>}
      </div>

      <Card className="mb-6">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-medium">
            {day === today ? "Lo que necesitás hoy" : `Objetivo del ${dayName.toLowerCase()}`}
            {hasTarget && target?.label && <span className="ml-2 rounded-full bg-accent/15 px-2 py-0.5 text-xs text-accent">{target.label}</span>}
          </h2>
          {!hasTarget && (
            <Link href="/alimentacion/objetivos" className="text-xs text-accent hover:underline">
              Cargar objetivo de los {dayName.toLowerCase()}{dayName.endsWith("s") ? "" : "s"} →
            </Link>
          )}
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <MacroProgress label="Calorías" unit="kcal" eaten={sum(dayMeals, "kcal")} target={target?.kcal ?? null} />
          <MacroProgress label="Proteínas" unit="g" eaten={protein} target={target?.p ?? null} />
          <MacroProgress label="Carbohidratos" unit="g" eaten={sum(dayMeals, "c")} target={target?.c ?? null} />
          <MacroProgress label="Grasas" unit="g" eaten={sum(dayMeals, "f")} target={target?.f ?? null} />
        </div>
        {weight && (
          <p className="mt-4 border-t border-line pt-3 text-xs tabular-nums text-muted">
            Por kg de peso ({fmt(weight)} kg): proteínas {fmt(protein / weight)} g/kg · carbohidratos {fmt(sum(dayMeals, "c") / weight)} g/kg
            {hasTarget && target?.p ? ` · objetivo de proteínas ${fmt(target.p / weight)} g/kg` : ""}
          </p>
        )}
      </Card>

      <div className="mb-6 grid gap-3 lg:grid-cols-3">
        <Card title="Comidas del día" className="lg:col-span-2">
          {dayMeals.length === 0 ? (
            <p className="text-sm text-muted">No hay comidas cargadas este día.</p>
          ) : (
            <ul className="divide-y divide-line">
              {MEAL_TYPES.flatMap((t) => dayMeals.filter((m) => m.type === t.value).map((m) => (
                <li key={m.id} className="flex items-start gap-3 py-3">
                  <span className="w-24 shrink-0 text-xs uppercase tracking-wide text-muted">{t.label}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm">{m.description}</p>
                    <p className="mt-0.5 text-xs tabular-nums text-muted">
                      {fmt(m.kcal, 0)} kcal · P {fmt(m.p, 0)} g · C {fmt(m.c, 0)} g · G {fmt(m.f, 0)} g
                    </p>
                  </div>
                  <DeleteButton action={deleteMeal} id={m.id} />
                </li>
              )))}
            </ul>
          )}
        </Card>

        <Card title="Agregar comida">
          <ActionForm action={addMeal} submitLabel="Agregar">
            <input type="hidden" name="eaten_on" value={day} />
            <div className="grid grid-cols-2 gap-3">
              <label className="col-span-2 block">
                <span className="mb-1 block text-xs text-muted">Tipo *</span>
                <select name="meal_type" required className="input" defaultValue="">
                  <option value="" disabled>Elegí…</option>
                  {MEAL_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </label>
              <Field name="description" label="¿Qué comiste?" type="text" required className="col-span-2" placeholder="ej.: 2 huevos, tostadas, café" />
              <Field name="kcal" label="Calorías" unit="kcal" />
              <Field name="protein_g" label="Proteínas" unit="g" />
              <Field name="carbs_g" label="Carbohidratos" unit="g" />
              <Field name="fat_g" label="Grasas" unit="g" />
            </div>
          </ActionForm>
        </Card>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card title="Calorías por día · últimos 30 días (kcal)"><TrendChart data={kcalSeries} unit="kcal" kind="bar" decimals={0} height={200} /></Card>
        <Card title="Proteínas por día · últimos 30 días (g)"><TrendChart data={protSeries} unit="g" kind="bar" decimals={0} height={200} /></Card>
      </div>
    </>
  );
}
