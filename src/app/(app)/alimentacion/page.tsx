// Nutrición: comidas del día, promedios contra el objetivo, adherencia a proteína, balance y evolución de 30 días.
import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { addDays, fmt, foodDayISO, longDate, shortDate, todayISO, toNum } from "@/lib/format";
import { weekStart } from "@/lib/training";
import { nutritionContext } from "@/lib/nutrition";
import { loadPlan } from "@/lib/plan";
import { MEAL_TYPES } from "@/lib/types";
import { MacroDay } from "@/components/MacroDay";
import { ALIMENTACION_TABS, Tabs } from "@/components/Tabs";
import { addMeal, deleteMeal, updateMeal } from "../actions";
import { ActionForm, DeleteButton, Field } from "@/components/forms";
import { TrendChart } from "@/components/TrendChart";
import { averages, energyBalance, proteinAdherence, PROTEIN_OK, totalsByDay } from "@/lib/nutritionStats";
import { NutritionAverages, ProteinAdherence } from "@/components/NutritionStats";
import { Card, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Nutrición" };

type Meal = { id: string; date: string; time: string; type: string; description: string; estimated: boolean; kcal: number | null; p: number | null; c: number | null; f: number | null };
const sum = (ms: Meal[], k: "kcal" | "p" | "c" | "f") => ms.reduce((s, m) => s + (m[k] ?? 0), 0);

export default async function AlimentacionPage(props: PageProps<"/alimentacion">) {
  const sp = await props.searchParams;
  const supabase = await createClient(); // primero la sesión: esto hace que la página se arme al momento de entrar
  const today = foodDayISO(); // hasta las 4 de la mañana, "hoy" sigue siendo ayer
  const day = typeof sp.fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.fecha) ? sp.fecha : today;
  const from = addDays(today, -30); // 30 días cerrados + hoy

  const [{ data: mealsData }, { data: garminData }, plan] = await Promise.all([
    supabase.from("meals")
      .select("id, eaten_on, meal_type, description, estimated, kcal, protein_g, carbs_g, fat_g, created_at")
      .gte("eaten_on", from < day ? from : day)
      .order("created_at", { ascending: true }),
    supabase.from("garmin_daily").select("day, kcal_total").gte("day", addDays(today, -35)).not("kcal_total", "is", null),
    loadPlan(supabase),
  ]);
  const nut = await nutritionContext(supabase, todayISO(), plan.week);
  const dayPlan = plan.week[new Date(`${day}T12:00:00Z`).getUTCDay()];
  const target = nut.forDate(day, dayPlan?.label ?? null);

  const meals: Meal[] = (mealsData ?? []).map((m) => ({
    id: m.id, date: m.eaten_on, type: m.meal_type,
    time: m.created_at ? new Date(m.created_at).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Argentina/Buenos_Aires" }) : "", description: m.description, estimated: !!m.estimated,
    kcal: toNum(m.kcal), p: toNum(m.protein_g), c: toNum(m.carbs_g), f: toNum(m.fat_g),
  }));
  const dayMeals = meals.filter((m) => m.date === day);
  const weight = nut.weight;
  const estKcal = sum(dayMeals.filter((m) => m.estimated), "kcal");
  const protein = sum(dayMeals, "p");

  // Totales por día de los últimos 30 días (solo días con algo cargado)
  const byDay = new Map<string, Meal[]>();
  for (const m of meals.filter((m) => m.date > from && m.date <= today)) {
    byDay.set(m.date, [...(byDay.get(m.date) ?? []), m]);
  }
  const days = [...byDay.keys()].sort();
  const kcalSeries = days.map((d) => ({ date: d, value: sum(byDay.get(d)!, "kcal") }));
  const protSeries = days.map((d) => ({ date: d, value: sum(byDay.get(d)!, "p") }));

  // Promedios, adherencia y balance: solo días cerrados (hoy todavía no terminó)
  const totals = totalsByDay(meals);
  const targetOf = (d: string) => nut.forDate(d);
  const avg7 = averages(totals, targetOf, today, 7), avg30 = averages(totals, targetOf, today, 30);
  const prot = proteinAdherence(totals, (d) => targetOf(d).p, today, 30);
  const burn = new Map((garminData ?? []).map((g) => [g.day as string, toNum(g.kcal_total)!]));
  const bal = energyBalance(totals, burn, today, 28);
  const todayBal = totals.has(today) && burn.has(today) ? { eat: totals.get(today)!.kcal, burn: burn.get(today)! } : null;

  return (
    <>
      <PageHeader title="Nutrición" subtitle="Comidas, calorías y macronutrientes"
        action={<Link href="/informe/nutricionista" className="btn-ghost shrink-0 text-accent">Informe para nutricionista →</Link>} />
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
              {dayMeals.map((m) => (
                <li key={m.id} className="flex flex-wrap items-start py-3">
                  <div className="flex w-full items-start gap-3">
                    <span className="w-14 shrink-0 pt-0.5 text-xs tabular-nums text-muted" title="Hora en que la cargaste">{m.time}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm"><span className="mr-1.5 text-xs uppercase tracking-wide text-muted">{MEAL_TYPES.find((t) => t.value === m.type)?.label ?? m.type}</span>{m.description}</p>
                      <p className="mt-0.5 text-xs tabular-nums text-muted">
                        {m.estimated && <span title="Valores estimados, no medidos">~ </span>}{fmt(m.kcal, 0)} kcal · G {fmt(m.f, 0)} g · C {fmt(m.c, 0)} g · P {fmt(m.p, 0)} g
                      </p>
                    </div>
                    <DeleteButton action={deleteMeal} id={m.id} />
                  </div>
                  <details className="group basis-full">
                    <summary className="ml-14 inline-block cursor-pointer list-none text-xs text-accent hover:underline"><span className="group-open:hidden">Editar</span><span className="hidden group-open:inline">Cerrar sin guardar</span></summary>
                    <div className="mt-2 rounded-lg border border-line p-3 sm:ml-14">
                      <ActionForm action={updateMeal} submitLabel="Guardar cambios" resetOnSuccess={false}>
                        <MealFields m={m} />
                      </ActionForm>
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Agregar comida">
          <ActionForm action={addMeal} submitLabel="Agregar">
            <input type="hidden" name="eaten_on" value={day} />
            <MealFields />
          </ActionForm>
        </Card>
      </div>

      <div className="mb-6 grid gap-3 lg:grid-cols-2">
        <Card title="Promedios vs objetivo">
          <NutritionAverages rows={[avg7, avg30]} />
        </Card>
        <Card title="Proteína · adherencia (últimos 30 días)">
          <ProteinAdherence a={prot} okPct={PROTEIN_OK} />
        </Card>
      </div>

      <Card title="Balance energético · comido vs gastado (Garmin)" className="mb-6">
        {bal.days.length === 0 && !todayBal ? (
          <p className="text-sm text-muted">Hace falta tener comidas cargadas y el gasto del reloj (Garmin) del mismo día.</p>
        ) : (
          <>
            {bal.weekly.length > 0 && (
              <ul className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {bal.weekly.map((w, i) => (
                  <li key={w.start} className="rounded-lg border border-line px-3 py-2">
                    <p className="text-xs text-muted">{i === 0 && w.start === weekStart(today) ? "Esta semana" : `Semana del ${shortDate(w.start).slice(0, -3)}`} · {w.days} {w.days === 1 ? "día" : "días"}</p>
                    <p className={`text-lg font-semibold tabular-nums ${w.avg < 0 ? "text-good" : "text-warn"}`}>
                      {w.avg < 0 ? "−" : "+"}{fmt(Math.abs(w.avg), 0)} <span className="text-xs font-normal text-muted">kcal/día · {w.avg < 0 ? "déficit" : "superávit"}</span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
            <table className="w-full text-sm tabular-nums">
              <thead className="text-left text-xs text-muted">
                <tr><th className="py-1 font-normal">Día</th><th className="text-right font-normal">Comido</th><th className="text-right font-normal">Gastado</th><th className="text-right font-normal">Diferencia</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {todayBal && (
                  <tr>
                    <td className="py-1.5">Hoy (hasta ahora)</td>
                    <td className="text-right">{fmt(todayBal.eat, 0)}</td>
                    <td className="text-right">{fmt(todayBal.burn, 0)}</td>
                    <td className="text-right text-muted">{todayBal.eat - todayBal.burn > 0 ? "+" : "−"}{fmt(Math.abs(todayBal.eat - todayBal.burn), 0)}</td>
                  </tr>
                )}
                {[...bal.days].reverse().slice(0, 14).map((b) => (
                  <tr key={b.date}>
                    <td className="py-1.5">{shortDate(b.date)}</td>
                    <td className="text-right">{fmt(b.eat, 0)}</td>
                    <td className="text-right">{fmt(b.burn, 0)}</td>
                    <td className={`text-right ${b.diff < 0 ? "text-good" : "text-warn"}`}>
                      {b.diff > 0 ? "+" : b.diff < 0 ? "−" : ""}{fmt(Math.abs(b.diff), 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-muted">Promedio semanal = media de los días completos de esa semana con comidas y gasto cargados. El gasto de Garmin es una estimación del reloj (metabolismo basal + actividad): sirve para ver la tendencia, no el número exacto de un día.</p>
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

/** Campos de una comida: vacíos para cargar, o con los datos de una comida para corregirla. */
function MealFields({ m }: { m?: Meal }) {
  const v = (n: number | null) => (n == null ? undefined : String(n));
  return (
    <div className="grid grid-cols-2 gap-3">
      {m && <input type="hidden" name="id" value={m.id} />}
      <label className={`block ${m ? "" : "col-span-2"}`}>
        <span className="mb-1 block text-xs text-muted">Tipo *</span>
        <select name="meal_type" required className="input" defaultValue={m?.type ?? ""}>
          <option value="" disabled>Elegí…</option>
          {MEAL_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </label>
      {m && <Field name="eaten_on" label="Día" type="date" required defaultValue={m.date} />}
      <Field name="description" label="¿Qué comiste?" type="text" required className="col-span-2" placeholder="ej.: 2 huevos, tostadas, café" defaultValue={m?.description} />
      <Field name="kcal" label="Calorías" unit="kcal" defaultValue={v(m?.kcal ?? null)} />
      <Field name="fat_g" label="Grasas" unit="g" defaultValue={v(m?.f ?? null)} />
      <Field name="carbs_g" label="Carbohidratos" unit="g" defaultValue={v(m?.c ?? null)} />
      <Field name="protein_g" label="Proteínas" unit="g" defaultValue={v(m?.p ?? null)} />
      <label className="col-span-2 flex items-center gap-2 text-sm text-muted">
        <input type="checkbox" name="estimated" className="h-4 w-4" defaultChecked={m?.estimated} />
        Valores estimados a ojo (se marcan con ~)
      </label>
    </div>
  );
}
