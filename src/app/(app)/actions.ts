"use server";
// Acciones que guardan y borran datos. Corren en el servidor y usan TU sesión,
// así que la base (con RLS) solo te deja tocar tus propias filas.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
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

function time(fd: FormData, name: string) {
  const v = String(fd.get(name) ?? "").trim();
  if (!v) return null;
  if (!/^\d{2}:\d{2}$/.test(v)) throw new InvalidInput("La hora no es válida.");
  return v;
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
      measured_at: time(fd, "measured_at"),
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
function mealRow(fd: FormData) {
  const mealType = String(fd.get("meal_type") ?? "");
  if (!MEAL_TYPES.some((m) => m.value === mealType)) throw new InvalidInput("Elegí el tipo de comida.");
  const description = text(fd, "description");
  if (!description) throw new InvalidInput("Falta completar: qué comiste.");
  return {
    eaten_on: date(fd, "eaten_on"),
    meal_type: mealType,
    description,
    kcal: num(fd, "kcal", "Calorías", 0, 10000),
    protein_g: num(fd, "protein_g", "Proteínas", 0, 1000),
    carbs_g: num(fd, "carbs_g", "Carbohidratos", 0, 2000),
    fat_g: num(fd, "fat_g", "Grasas", 0, 1000),
    estimated: fd.get("estimated") === "on",
  };
}

export async function addMeal(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(["/alimentacion", "/"], async () => {
    const row = mealRow(fd);
    const supabase = await createClient();
    return supabase.from("meals").insert(row);
  });
}

/** Corregir una comida ya cargada (cualquier día; también se puede mover de fecha). */
export async function updateMeal(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(["/alimentacion", "/", "/progreso", "/informe/nutricionista"], async () => {
    const id = String(fd.get("id") ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new InvalidInput("No encontré esa comida.");
    const row = mealRow(fd);
    const supabase = await createClient();
    return supabase.from("meals").update(row).eq("id", id);
  });
}

// ───────────── Borrar ─────────────
async function remove(table: "weigh_ins" | "anthropometry" | "meals" | "routines" | "routine_exercises" | "training_phases" | "goals", fd: FormData, paths: string[]) {
  const id = String(fd.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  const supabase = await createClient();
  await supabase.from(table).delete().eq("id", id);
  paths.forEach((p) => revalidatePath(p));
}
export async function deleteWeighIn(fd: FormData) { await remove("weigh_ins", fd, ["/cuerpo", "/"]); }
export async function deleteAnthropometry(fd: FormData) { await remove("anthropometry", fd, ["/cuerpo/antropometria", "/"]); }
export async function deleteMeal(fd: FormData) { await remove("meals", fd, ["/alimentacion", "/"]); }

// ───────────── Objetivo de alimentación por tipo de día (entreno / descanso) ─────────────
export async function saveNutritionPlan(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(["/alimentacion", "/alimentacion/objetivos", "/"], async () => {
    const row = {
      kcal_train: Math.round(num(fd, "kcal_train", "Calorías de día de entreno", 800, 6000, true)!),
      kcal_rest: Math.round(num(fd, "kcal_rest", "Calorías de día de descanso", 800, 6000, true)!),
      protein_g_per_kg: num(fd, "protein_g_per_kg", "Proteínas por kg", 0.8, 3.5, true),
      fat_g: Math.round(num(fd, "fat_g", "Grasas", 20, 250, true)!),
      fat_min_g_per_kg: num(fd, "fat_min_g_per_kg", "Piso de grasas por kg", 0.3, 2, true),
      updated_at: new Date().toISOString(),
    };
    const supabase = await createClient();
    return supabase.from("nutrition_plan").upsert(row, { onConflict: "user_id" });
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

// ───────────── Garmin (a pedido, vía GitHub Actions) ─────────────
export async function syncGarmin(_prev?: unknown): Promise<ActionResult> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return { error: "Tenés que iniciar sesión." };
  const { dispatchGarmin } = await import("@/lib/garminSync");
  const r = await dispatchGarmin();
  return r.error ? { error: r.error } : { ok: true, message: r.message };
}

// ───────────── Actualizar todo (botón ↻ del Panel): Strava ya, Garmin a pedido ─────────────
export async function syncAll(_prev?: unknown): Promise<ActionResult> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return { error: "Tenés que iniciar sesión." };
  const [{ syncActivities }, { dispatchGarmin, garminSyncConfigured }] = await Promise.all([import("@/lib/strava"), import("@/lib/garminSync")]);
  const { data: conn } = await supabase.from("strava_connections").select("athlete_id").maybeSingle();
  const [s, g] = await Promise.all([
    conn ? syncActivities(supabase) : Promise.resolve(null),
    garminSyncConfigured() ? dispatchGarmin() : Promise.resolve(null),
  ]);
  revalidatePath("/", "layout");
  const parts: string[] = [];
  if (s) parts.push(s.error ? `Strava: ${s.error}` : s.imported ? `Strava: ${s.imported} actividades nuevas` : "Strava al día");
  if (g) parts.push(g.error ? `Garmin: ${g.error}` : "Garmin actualizándose (2-3 min)");
  else parts.push("Garmin se actualiza solo 2 veces por día");
  return { ok: true, message: parts.join(" · "), garmin: !!g && !g.error };
}

export async function disconnectStrava() {
  const { disconnect } = await import("@/lib/strava");
  const supabase = await createClient();
  await disconnect(supabase);
  revalidatePath("/entrenamientos");
  revalidatePath("/");
}

// ───────────── Plan: rutinas, semana tipo, fases y objetivos ─────────────
// Muchas pantallas muestran el plan (panel, calendario, rutinas, gimnasio): las refrescamos todas.
const PLAN = ["/"];
function isId(v: string) { return /^[0-9a-f-]{36}$/i.test(v); }
function id(fd: FormData, name = "id") {
  const v = String(fd.get(name) ?? "");
  if (!isId(v)) throw new InvalidInput("Falta elegir a qué corresponde.");
  return v;
}
async function runPlan(fn: () => Promise<{ error: { message: string } | null }>) {
  const r = await run(PLAN, fn);
  if (r?.ok) revalidatePath("/", "layout");
  return r;
}
const PHASE_KINDS = ["progresion", "fuerte", "descarga", "taper", "mantenimiento"];
const DAY_KINDS = ["gym", "cardio", "descanso", "otro"];

/** Esquema de un ejercicio de la rutina, leído del formulario. */
function exerciseFields(fd: FormData) {
  const exercise = text(fd, "exercise");
  const label = text(fd, "label");
  if (!exercise && !label) throw new InvalidInput("Elegí un ejercicio de la lista o escribí un nombre.");
  const repsMin = num(fd, "reps_min", "Repeticiones mínimas", 1, 100);
  const repsMax = num(fd, "reps_max", "Repeticiones máximas", 1, 100);
  if (repsMin != null && repsMax != null && repsMax < repsMin) throw new InvalidInput("Las repeticiones máximas no pueden ser menos que las mínimas.");
  return {
    exercise, label,
    sets: num(fd, "sets", "Series", 1, 20),
    reps_min: repsMin, reps_max: repsMax ?? repsMin,
    target_weight_kg: num(fd, "target", "Peso", 0, 500),
    notes: text(fd, "notes"),
  };
}

export async function createRoutine(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runPlan(async () => {
    const name = text(fd, "name");
    if (!name) throw new InvalidInput("Poné un nombre a la rutina.");
    const supabase = await createClient();
    const { count } = await supabase.from("routines").select("id", { count: "exact", head: true });
    return supabase.from("routines").insert({ name, notes: text(fd, "notes"), sort: count ?? 0 });
  });
}

export async function updateRoutine(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runPlan(async () => {
    const name = text(fd, "name");
    if (!name) throw new InvalidInput("Poné un nombre a la rutina.");
    const supabase = await createClient();
    return supabase.from("routines").update({ name, notes: text(fd, "notes") }).eq("id", id(fd));
  });
}

export async function deleteRoutine(fd: FormData) {
  await remove("routines", fd, PLAN);
  revalidatePath("/", "layout");
  redirect("/entrenamientos/rutinas");
}

export async function addRoutineExercise(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runPlan(async () => {
    const routine_id = id(fd, "routine_id");
    const row = exerciseFields(fd);
    const supabase = await createClient();
    const { data } = await supabase.from("routine_exercises").select("position")
      .eq("routine_id", routine_id).order("position", { ascending: false }).limit(1);
    return supabase.from("routine_exercises").insert({ ...row, routine_id, position: (data?.[0]?.position ?? -1) + 1 });
  });
}

export async function updateRoutineExercise(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runPlan(async () => {
    const supabase = await createClient();
    return supabase.from("routine_exercises").update(exerciseFields(fd)).eq("id", id(fd));
  });
}

export async function deleteRoutineExercise(fd: FormData) {
  await remove("routine_exercises", fd, PLAN);
  revalidatePath("/", "layout");
}

/** Sube o baja un ejercicio un lugar dentro de la rutina. */
export async function moveRoutineExercise(fd: FormData) {
  const exId = String(fd.get("id") ?? "");
  const dir = fd.get("dir") === "up" ? -1 : 1;
  if (!isId(exId)) return;
  const supabase = await createClient();
  const { data: me } = await supabase.from("routine_exercises").select("routine_id").eq("id", exId).maybeSingle();
  if (!me) return;
  const { data: list } = await supabase.from("routine_exercises").select("id, position")
    .eq("routine_id", me.routine_id).order("position").order("id");
  const ids = (list ?? []).map((r) => r.id);
  const i = ids.indexOf(exId), j = i + dir;
  if (i < 0 || j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  await Promise.all(ids.map((x, pos) => supabase.from("routine_exercises").update({ position: pos }).eq("id", x)));
  revalidatePath("/", "layout");
}

export async function saveWeekPlan(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runPlan(async () => {
    const rows = [0, 1, 2, 3, 4, 5, 6].map((wd) => {
      const kind = String(fd.get(`kind_${wd}`) ?? "descanso");
      if (!DAY_KINDS.includes(kind)) throw new InvalidInput("Tipo de día no válido.");
      const r = String(fd.get(`routine_${wd}`) ?? "");
      return { weekday: wd, kind, routine_id: kind === "gym" && isId(r) ? r : null, label: text(fd, `label_${wd}`) };
    });
    const supabase = await createClient();
    return supabase.from("week_plan").upsert(rows, { onConflict: "user_id,weekday" });
  });
}

export async function addPhase(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runPlan(async () => {
    const name = text(fd, "name");
    if (!name) throw new InvalidInput("Poné un nombre a la fase.");
    const kind = String(fd.get("kind") ?? "");
    if (!PHASE_KINDS.includes(kind)) throw new InvalidInput("Elegí el tipo de fase.");
    const start_date = date(fd, "start_date"), end_date = date(fd, "end_date");
    if (end_date < start_date) throw new InvalidInput("La fecha de fin tiene que ser después del inicio.");
    const supabase = await createClient();
    return supabase.from("training_phases").insert({ name, kind, start_date, end_date, goal: text(fd, "goal") });
  });
}
export async function deletePhase(fd: FormData) { await remove("training_phases", fd, PLAN); revalidatePath("/", "layout"); }

export async function addGoal(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runPlan(async () => {
    const title = text(fd, "title");
    if (!title) throw new InvalidInput("Poné un nombre al objetivo.");
    const due = String(fd.get("due_date") ?? "");
    const supabase = await createClient();
    return supabase.from("goals").insert({ title, due_date: due ? date(fd, "due_date") : null, detail: text(fd, "detail") });
  });
}
export async function deleteGoal(fd: FormData) { await remove("goals", fd, PLAN); revalidatePath("/", "layout"); }
export async function toggleGoal(fd: FormData) {
  const goalId = String(fd.get("id") ?? "");
  if (!isId(goalId)) return;
  const supabase = await createClient();
  await supabase.from("goals").update({ done: fd.get("done") === "1" }).eq("id", goalId);
  revalidatePath("/", "layout");
}

/** Elegir a mano qué rutina fue una sesión de gimnasio ("" = que la adivine sola). */
export async function setSessionRoutine(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runPlan(async () => {
    const session = Number(fd.get("session_id"));
    if (!Number.isSafeInteger(session)) throw new InvalidInput("Sesión no válida.");
    const r = String(fd.get("routine_id") ?? "");
    const supabase = await createClient();
    return supabase.from("strength_sessions").update({ routine_id: isId(r) ? r : null }).eq("id", session);
  });
}

// ───────────── Eventos del calendario (carrera, fútbol, etc.) ─────────────
const EVENT_KIND_VALUES = ["carrera", "deporte", "gym", "cardio", "descanso", "otro"];
const CAL = ["/calendario", "/", "/alimentacion"];
export async function addEvent(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(CAL, async () => {
    const title = text(fd, "title");
    if (!title) throw new InvalidInput("Poné un nombre al evento (ej. Fútbol, Carrera 10K).");
    const kind = String(fd.get("kind") ?? "otro");
    if (!EVENT_KIND_VALUES.includes(kind)) throw new InvalidInput("Tipo de evento no válido.");
    const eventDate = date(fd, "event_date");
    const repeat = fd.get("repeat_weekly") === "on";
    const untilRaw = String(fd.get("repeat_until") ?? "").trim();
    if (untilRaw && !/^\d{4}-\d{2}-\d{2}$/.test(untilRaw)) throw new InvalidInput("La fecha de fin no es válida.");
    if (repeat && untilRaw && untilRaw < eventDate) throw new InvalidInput("La fecha de fin no puede ser antes del primer día.");
    const routine = String(fd.get("routine_id") ?? "");
    const row = {
      event_date: eventDate, title, kind,
      start_time: time(fd, "start_time"),
      repeat_weekly: repeat, repeat_until: repeat && untilRaw ? untilRaw : null,
      replaces_plan: fd.get("replaces_plan") === "on",
      routine_id: kind === "gym" && isId(routine) ? routine : null,
      notes: text(fd, "notes"),
    };
    const supabase = await createClient();
    return supabase.from("calendar_events").insert(row);
  });
}
export async function deleteEvent(fd: FormData) {
  const eid = String(fd.get("id") ?? "");
  if (!isId(eid)) return;
  const supabase = await createClient();
  await supabase.from("calendar_events").delete().eq("id", eid);
  CAL.forEach((p) => revalidatePath(p));
}
/** Saca un solo día de un evento que se repite (ej. "este domingo no hay fútbol"). */
export async function skipEventDay(fd: FormData) {
  const eid = String(fd.get("id") ?? ""), day = String(fd.get("date") ?? "");
  if (!isId(eid) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
  const supabase = await createClient();
  const { data } = await supabase.from("calendar_events").select("skip_dates").eq("id", eid).maybeSingle();
  if (!data) return;
  await supabase.from("calendar_events").update({ skip_dates: [...new Set([...(data.skip_dates ?? []), day])] }).eq("id", eid);
  CAL.forEach((p) => revalidatePath(p));
}

// ───────────── Reacomodar: mover lo de un día a otro (intercambia los dos días) ─────────────
const ISO = /^\d{4}-\d{2}-\d{2}$/;
export async function movePlan(from: string, to: string): Promise<ActionResult> {
  if (!ISO.test(from) || !ISO.test(to)) return { error: "Fecha no válida." };
  if (from === to) return { ok: true };
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return { error: "Tenés que iniciar sesión." };
  const [{ loadPlan }, ev] = await Promise.all([import("@/lib/plan"), import("@/lib/events")]);
  const lo = from < to ? from : to, hi = from < to ? to : from;
  const [plan, events, ov] = await Promise.all([loadPlan(supabase), ev.loadEvents(supabase, lo, hi), ev.loadOverrides(supabase, lo, hi)]);
  const occ = ev.occurrences(events, lo, hi);
  const A = ev.effectiveDay(plan.week, occ, from, ov), B = ev.effectiveDay(plan.week, occ, to, ov);

  // Un evento que manda ese día se mueve como evento (los que se repiten: se saltea ese día y se copia al otro).
  const moveEvents = async (src: string, dst: string, d: typeof A) => {
    for (const e of d.events.filter((x) => x.replacesPlan)) {
      if (!e.repeatWeekly) {
        await supabase.from("calendar_events").update({ event_date: dst }).eq("id", e.id);
      } else {
        await supabase.from("calendar_events").update({ skip_dates: [...new Set([...e.skipDates, src])] }).eq("id", e.id);
        await supabase.from("calendar_events").insert({
          event_date: dst, title: e.title, kind: e.kind, start_time: e.time, replaces_plan: true, routine_id: e.routineId, notes: e.notes,
        });
      }
    }
  };
  // Si lo que queda en un día es igual a su semana tipo, no hace falta guardarlo como reacomodado.
  const sameAsTemplate = (day: string, d: typeof A) => {
    const t = plan.week[new Date(`${day}T12:00:00Z`).getUTCDay()];
    return !!t && t.kind === d.kind && (t.routineId ?? null) === (d.routineId ?? null) && (t.label ?? null) === (d.label ?? null)
      && !occ.some((o) => o.on === day && o.replacesPlan);
  };
  const place = async (day: string, d: typeof A, origin: string) => {
    if (sameAsTemplate(day, d)) return supabase.from("plan_overrides").delete().eq("day", day);
    return supabase.from("plan_overrides").upsert(
      { day, kind: d.kind, routine_id: d.routineId, label: d.label, moved_from: d.movedFrom && d.movedFrom === day ? null : origin },
      { onConflict: "user_id,day" });
  };

  if (A.overridden) { await moveEvents(from, to, A); await supabase.from("plan_overrides").delete().eq("day", to); }
  else { const r = await place(to, A, from); if (r.error) return { error: r.error.message }; }
  if (B.overridden) { await moveEvents(to, from, B); await supabase.from("plan_overrides").delete().eq("day", from); }
  else { const r = await place(from, B, to); if (r.error) return { error: r.error.message }; }

  CAL.forEach((p) => revalidatePath(p));
  return { ok: true };
}

/** Deshace lo reacomodado en un día: vuelve a lo de la semana tipo (o al evento). */
export async function resetDay(fd: FormData) {
  const day = String(fd.get("date") ?? "");
  if (!ISO.test(day)) return;
  const supabase = await createClient();
  await supabase.from("plan_overrides").delete().eq("day", day);
  CAL.forEach((p) => revalidatePath(p));
}

// ───────────── Check-in subjetivo del día (1 a 5) ─────────────
export async function saveCheckin(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(["/", "/cuerpo/recuperacion"], async () => {
    const scale = (name: string, label: string) => { const v = num(fd, name, label, 1, 5); return v == null ? null : Math.round(v); };
    const row = {
      day: date(fd, "day"),
      rpe: scale("rpe", "Esfuerzo"), hunger: scale("hunger", "Hambre"), mood: scale("mood", "Ánimo"), energy: scale("energy", "Energía"),
      notes: text(fd, "notes"), updated_at: new Date().toISOString(),
    };
    if (row.rpe == null && row.hunger == null && row.mood == null && row.energy == null && !row.notes) {
      throw new InvalidInput("Marcá al menos uno de los cuatro.");
    }
    const supabase = await createClient();
    return supabase.from("daily_checkins").upsert(row, { onConflict: "user_id,day" });
  });
}

// ───────────── Peso meta (línea punteada en la tendencia) ─────────────
export async function saveWeightGoal(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(["/cuerpo", "/"], async () => {
    const target = num(fd, "target_weight_kg", "Peso meta", 30, 250);
    const supabase = await createClient();
    return supabase.from("nutrition_plan").upsert({ target_weight_kg: target, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  });
}

// ───────────── Notas para la nutricionista ─────────────
export async function saveShareNotes(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(["/informe/nutricionista"], async () => {
    const notes = String(fd.get("share_notes") ?? "").trim().slice(0, 2000) || null;
    const supabase = await createClient();
    return supabase.from("nutrition_plan").upsert({ share_notes: notes, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  });
}
