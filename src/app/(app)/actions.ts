"use server";
// Acciones que guardan y borran datos. Corren en el servidor y usan TU sesión,
// así que la base (con RLS) solo te deja tocar tus propias filas.
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { MEAL_TYPES, type ActionResult } from "@/lib/types";

class InvalidInput extends Error {}

/** Lee un número del formulario. Acepta "72,5" o "72.5". Valida rango. */
function num(fd: FormData, name: string, label: string, min: number, max: number, required = false) {
  const raw = String(fd.get(name) ?? "").trim().replace(",", ".");
  if (raw === "") {
    if (required) throw new InvalidInput(`Falta completar: ${label}.`);
    return null;
  }
  const n = Number(raw);
  if (!Number.isFinite(n) || n < min || n > max) {
    throw new InvalidInput(`${label}: tiene que ser un número entre ${min} y ${max}.`);
  }
  return n;
}

function text(fd: FormData, name: string) {
  const v = String(fd.get(name) ?? "").trim();
  return v === "" ? null : v.slice(0, 500);
}

function date(fd: FormData, name: string) {
  const v = String(fd.get(name) ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new InvalidInput("La fecha no es válida.");
  return v;
}

/** Envuelve una acción: convierte errores en un mensaje entendible. */
async function run(paths: string[], fn: () => Promise<{ error: { message: string } | null }>): Promise<ActionResult> {
  try {
    const { error } = await fn();
    if (error) {
      console.error(error);
      return { error: "No se pudo guardar. Probá de nuevo." };
    }
  } catch (e) {
    if (e instanceof InvalidInput) return { error: e.message };
    throw e;
  }
  paths.forEach((p) => revalidatePath(p));
  return { ok: true };
}

// ───────────── Pesajes ─────────────
export async function addWeighIn(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(["/cuerpo", "/"], async () => {
    const row = {
      measured_on: date(fd, "measured_on"),
      weight_kg: num(fd, "weight_kg", "Peso", 20, 300, true),
      body_fat_pct: num(fd, "body_fat_pct", "% grasa", 2, 70),
      muscle_pct: num(fd, "muscle_pct", "% músculo", 5, 70),
      visceral_fat: num(fd, "visceral_fat", "Grasa visceral", 1, 30),
      notes: text(fd, "notes"),
    };
    const supabase = await createClient();
    return supabase.from("weigh_ins").insert(row);
  });
}

// ───────────── Antropometría (formato ISAKMetry Express) ─────────────
const SKINFOLDS = ["sf_triceps", "sf_subscapular", "sf_supraspinale", "sf_abdominal", "sf_thigh", "sf_calf"];
const GIRTHS = ["g_arm_relaxed", "g_arm_flexed", "g_waist", "g_hip", "g_thigh", "g_calf"];

export async function addAnthropometry(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(["/cuerpo/antropometria", "/"], async () => {
    const row: Record<string, unknown> = {
      measured_on: date(fd, "measured_on"),
      evaluator: text(fd, "evaluator"),
      weight_kg: num(fd, "weight_kg", "Masa corporal", 20, 300),
      height_cm: num(fd, "height_cm", "Talla", 100, 250),
      fat_mass_kg: num(fd, "fat_mass_kg", "Masa grasa", 0.5, 200),
      fat_free_mass_kg: num(fd, "fat_free_mass_kg", "Masa libre de grasa", 10, 250),
      adipose_tissue_kg: num(fd, "adipose_tissue_kg", "Tejido adiposo", 0.5, 200),
      muscle_tissue_kg: num(fd, "muscle_tissue_kg", "Tejido muscular", 5, 200),
      notes: text(fd, "notes"),
    };
    for (const k of SKINFOLDS) row[k] = num(fd, k, "Pliegue", 1, 80);
    for (const k of GIRTHS) row[k] = num(fd, k, "Perímetro", 10, 200);
    const filled = Object.entries(row).filter(([k, v]) => !["measured_on", "evaluator", "notes"].includes(k) && v !== null);
    if (filled.length === 0) throw new InvalidInput("Cargá al menos una medida del estudio.");
    const supabase = await createClient();
    return supabase.from("anthropometry").insert(row);
  });
}

// ───────────── Comidas ─────────────
export async function addMeal(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(["/alimentacion", "/"], async () => {
    const mealType = String(fd.get("meal_type") ?? "");
    if (!MEAL_TYPES.some((m) => m.value === mealType)) throw new InvalidInput("Elegí el tipo de comida.");
    const description = text(fd, "description");
    if (!description) throw new InvalidInput("Falta completar: qué comiste.");
    const row = {
      eaten_on: date(fd, "eaten_on"),
      meal_type: mealType,
      description,
      kcal: num(fd, "kcal", "Calorías", 0, 10000),
      protein_g: num(fd, "protein_g", "Proteínas", 0, 1000),
      carbs_g: num(fd, "carbs_g", "Carbohidratos", 0, 2000),
      fat_g: num(fd, "fat_g", "Grasas", 0, 1000),
    };
    const supabase = await createClient();
    return supabase.from("meals").insert(row);
  });
}

// ───────────── Borrar ─────────────
async function remove(table: "weigh_ins" | "anthropometry" | "meals", fd: FormData, paths: string[]) {
  const id = String(fd.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  const supabase = await createClient();
  await supabase.from(table).delete().eq("id", id);
  paths.forEach((p) => revalidatePath(p));
}
export async function deleteWeighIn(fd: FormData) { await remove("weigh_ins", fd, ["/cuerpo", "/"]); }
export async function deleteAnthropometry(fd: FormData) { await remove("anthropometry", fd, ["/cuerpo/antropometria", "/"]); }
export async function deleteMeal(fd: FormData) { await remove("meals", fd, ["/alimentacion", "/"]); }

// ───────────── Objetivos de alimentación por día de la semana ─────────────
export async function saveNutritionTargets(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(["/alimentacion", "/alimentacion/objetivos", "/"], async () => {
    const rows = [0, 1, 2, 3, 4, 5, 6].map((wd) => ({
      weekday: wd,
      day_label: text(fd, `label_${wd}`),
      kcal: num(fd, `kcal_${wd}`, "Calorías", 0, 10000),
      protein_g: num(fd, `protein_${wd}`, "Proteínas", 0, 1000),
      carbs_g: num(fd, `carbs_${wd}`, "Carbohidratos", 0, 2000),
      fat_g: num(fd, `fat_${wd}`, "Grasas", 0, 1000),
      updated_at: new Date().toISOString(),
    }));
    const supabase = await createClient();
    return supabase.from("nutrition_targets").upsert(rows, { onConflict: "user_id,weekday" });
  });
}

// ───────────── Strava ─────────────
export async function syncStrava(): Promise<ActionResult> {
  const { syncActivities } = await import("@/lib/strava");
  const supabase = await createClient();
  const r = await syncActivities(supabase);
  revalidatePath("/entrenamientos");
  revalidatePath("/");
  if (r.error) return { error: r.error };
  return { ok: true, message: r.imported === 0 ? "Ya estaba todo al día." : `Listo: ${r.imported} actividades actualizadas.` };
}

export async function disconnectStrava() {
  const { disconnect } = await import("@/lib/strava");
  const supabase = await createClient();
  await disconnect(supabase);
  revalidatePath("/entrenamientos");
  revalidatePath("/");
}
