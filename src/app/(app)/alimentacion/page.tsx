// Alimentación: comidas del día, totales y evolución de los últimos 30 días.
import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { addDays, fmt, foodDayISO, longDate, shortDate, todayISO, toNum } from "@/lib/format";
import { nutritionContext } from "@/lib/nutrition";
import { loadPlan } from "@/lib/plan";
import { MEAL_TYPES } from "@/lib/types";
import { MacroDay } from "@/components/MacroDay";
import { ALIMENTACION_TABS, Tabs } from "@/components/Tabs";
import { addMeal, deleteMeal } from "../actions";
import { ActionForm, DeleteButton, Field } from "@/components/forms";
import { TrendChart } from "@/components/TrendChart";
import { Card, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Alimentación" };

type Meal = { id: string; date: string; type: string; description: string; estimated: boolean; kcal: number | null; p: number | null; c: number | null; f: number | null };
const sum = (ms: Meal[], k: "kcal" | "p" | "c" | "f") => ms.reduce((s, m) => s + (m[k] ?? 0), 0);

export default async function AlimentacionPage(props: PageProps<"/alimentacion">) {
  const sp = await props.searchParams;
  const supabase = await createClient(); // primero la sesión: esto hace que la página se arme al momento de entrar
  const today = foodDayISO(); // hasta las 4 de la mañana, "hoy" sigue siendo ayer
  const day = typeof sp.fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.fecha) ? sp.fecha : today;
  const from = addDays(today, -29);

  const [{ data: mealsData }, { data: garminData }, plan] = await Promise.all([
    supabase.from("meals")
      .select("id, eaten_on, meal_type, description, estimated, kcal, protein_g, carbs_g, fat_g")
      .gte("eaten_on", from < day ? from : day)
      .order("created_at", { ascending: true }),
    supabase.from("garmin_daily").select("day, kcal_total").gte("day", addDays(today, -13)).not("kcal_total", "is", null),
    loadPlan(supabase),
  ]);
  const nut = await nutritionContext(supabase, todayISO(), plan.week);
  const dayPlan = plan.week[new Date(`${day}T12:00:00Z`).getUTCDay()];
  const target = nut.forDate(day, dayPlan?.label ?? null);

  const meals: Meal[] = (mealsData ?? []).map((m) => ({
    id: m.id, date: m.eaten_on, type: m.meal_type, description: m.description, estimated: !!m.estimated,
    kcal: toNum(m.kcal), p: toNum(m.protein_g), c: toNum(m.carbs_g), f: toNum(m.fat_g),
  }));
  const dayMeals = meals.filter((m) => m.date === day);
  const weight = nut.weight;
  const estKcal = sum(dayMeals.filter((m) => m.estimated), "kcal");
  const protein = sum(dayMeals, "p");

  // Totales por día de los últimos 30 días (solo días con algo cargado)
  const byDay = new Map<string, Meal[]>();
  for (const m of meals.filter((m) => m.date >= from && m.date <= today)) {
    byDay.set(m.date, [...(byDay.get(m.date) ?? []), m]);
  }
  const days = [...byDay.keys()].sort();
  const kcalSeries = days.map((d) => ({ date: d, value: sum(byDay.get(d)!, "kcal") }));
  const protSeries = days.map((d) => ({ date: d, value: sum(byDay.get(d)!, "p") }));

  // Balance energético: lo que comiste vs lo que gastaste según Garmin (últimos 14 días)
  const burn = new Map((garminData ?? []).map((g) => [g.day as string, toNum(g.kcal_total)!]));
  const balance = Array.from({ length: 14 }, (_, i) => addDays(today, -i))
    .filter((d) => byDay.has(d) && burn.has(d))
    .map((d) => ({ date: d, eat: sum(byDay.get(d)!, "kcal"), burn: burn.get(d)!, partial: d === todayISO() }));
  const closed = balance.filter((b) => !b.partial);
  const avgDiff = closed.length ? closed.reduce((s, b) => s + b.eat - b.burn, 0) / closed.length : null;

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
            {day === today ? "Lo que necesitás hoy" : "Objetivo de ese día"}
            <span className={`ml-2 rounded-full px-2 py-0.5 text-xs ${target.kind === "descanso" ? "bg-foreground/5 text-muted" : "bg-accent/15 text-accent"}`}>
              {target.kind === "descanso" ? "Día de descanso" : "Día de entreno"}{target.label ? ` · ${target.label}` : ""}
            </span>
          </h2>
          <Link href="/alimentacion/objetivos" className="text-xs text-accent hover:underline">Cambiar objetivos →</Link>
        </div>
        <MacroDay eaten={{ kcal: sum(dayMeals, "kcal"), f: sum(dayMeals, "f"), c: sum(dayMeals, "c"), p: protein }}
          target={{ kcal: target.kcal, f: target.f, c: target.c, p: target.p }}
          meals={dayMeals.map((m) => ({ type: m.type, kcal: m.kcal, f: m.f, c: m.c, p: m.p }))} />
        {estKcal > 0 && (
          <p className="mt-2 text-xs tabular-nums text-muted">
            ~ {fmt(estKcal, 0)} de {fmt(sum(dayMeals, "kcal"), 0)} kcal son estimadas (no medidas).
          </p>
        )}
        {weight && (
          <p className="mt-4 border-t border-line pt-3 text-xs tabular-nums text-muted">
            Por kg de peso ({fmt(weight)} kg): carbohidratos {fmt(sum(dayMeals, "c") / weight)} g/kg · proteínas {fmt(protein / weight)} g/kg
            {` · objetivo de proteínas ${fmt(target.p / weight)} g/kg`}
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
                      {m.estimated && <span title="Valores estimados, no medidos">~ </span>}{fmt(m.kcal, 0)} kcal · G {fmt(m.f, 0)} g · C {fmt(m.c, 0)} g · P {fmt(m.p, 0)} g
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
              <Field name="fat_g" label="Grasas" unit="g" />
              <Field name="carbs_g" label="Carbohidratos" unit="g" />
              <Field name="protein_g" label="Proteínas" unit="g" />
              <label className="col-span-2 flex items-center gap-2 text-sm text-muted">
                <input type="checkbox" name="estimated" className="h-4 w-4" />
                Valores estimados a ojo (se marcan con ~)
              </label>
            </div>
          </ActionForm>
        </Card>
      </div>

      <Card title="Balance energético · comido vs gastado (Garmin)" className="mb-6">
        {balance.length === 0 ? (
          <p className="text-sm text-muted">Hace falta tener comidas cargadas y el gasto del reloj (Garmin) del mismo día.</p>
        ) : (
          <>
            {avgDiff !== null && (
              <p className="mb-3 text-sm">
                Promedio de {closed.length} {closed.length === 1 ? "día" : "días"} completos:{" "}
                <span className={`font-medium tabular-nums ${avgDiff < 0 ? "text-good" : "text-warn"}`}>
                  {avgDiff < 0 ? `déficit de ${fmt(-avgDiff, 0)} kcal/día` : `superávit de ${fmt(avgDiff, 0)} kcal/día`}
                </span>
                {avgDiff < 0 && <span className="text-muted"> (≈ {fmt((-avgDiff * 7) / 7700, 2)} kg de grasa por semana)</span>}
              </p>
            )}
            <table className="w-full text-sm tabular-nums">
              <thead className="text-left text-xs text-muted">
                <tr><th className="py-1 font-normal">Día</th><th className="text-right font-normal">Comido</th><th className="text-right font-normal">Gastado</th><th className="text-right font-normal">Diferencia</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {balance.map((b) => (
                  <tr key={b.date}>
                    <td className="py-1.5">{b.partial ? "Hoy (hasta ahora)" : shortDate(b.date)}</td>
                    <td className="text-right">{fmt(b.eat, 0)}</td>
                    <td className="text-right">{fmt(b.burn, 0)}</td>
                    <td className={`text-right ${b.partial ? "text-muted" : b.eat - b.burn < 0 ? "text-good" : "text-warn"}`}>
                      {b.eat - b.burn > 0 ? "+" : b.eat - b.burn < 0 ? "−" : ""}{fmt(Math.abs(b.eat - b.burn), 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-muted">El gasto de Garmin es una estimación del reloj (metabolismo basal + actividad). Sirve para ver la tendencia, no el número exacto de un día.</p>
          </>
        )}
      </Card>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card title="Calorías por día · últimos 30 días (kcal)"><TrendChart data={kcalSeries} unit="kcal" kind="bar" decimals={0} height={200} /></Card>
        <Card title="Proteínas por día · últimos 30 días (g)"><TrendChart data={protSeries} unit="g" kind="bar" decimals={0} height={200} /></Card>
      </div>
    </>
  );
}
