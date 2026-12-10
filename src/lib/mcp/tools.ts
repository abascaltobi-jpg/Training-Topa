// Herramientas que Claude (el "entrenador") puede usar a través del conector.
// Cada herramienta corre con TU sesión de Supabase (la que autorizaste en Claude),
// así que las reglas RLS de la base siguen protegiendo todo: solo ve y toca lo tuyo.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { addDays, foodDayISO, nowTimeAR, todayISO, toNum } from "@/lib/format";
import { dailyWeights, nutritionContext } from "@/lib/nutrition";
import { isakDerived } from "@/lib/isak";
import { effectiveDay, loadEvents, loadOverrides, occurrences } from "@/lib/events";
import { loadGym, exerciseHistory, setsByMuscle, MUSCLE_ES } from "@/lib/gym";
import {
  PHASE_KINDS, exerciseLabel, loadPlan, nextPhase, phaseOn, phaseWeek, routineFor, scheme, setsText, suggest, weekdayOf,
  kindForToday,
} from "@/lib/plan";
import { HRV_STATUS, loadRecovery, readiness } from "@/lib/recovery";
import { fmtPace, isStrength, sportLabel, weekStart } from "@/lib/training";
import { MEAL_TYPES } from "@/lib/types";
import { acwrZone, formZone, loadActivities, loadSeries } from "@/lib/load";
import { weeklyReport } from "@/lib/report";

const DAY_NAMES = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MEAL_VALUES = MEAL_TYPES.map((m) => m.value) as [string, ...string[]];

/** Respuesta de una herramienta: el contenido va como JSON legible. */
function ok(data: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 1) }] };
}
function fail(msg: string) {
  return { content: [{ type: "text" as const, text: msg }], isError: true };
}
const round = (n: number | null | undefined, d = 1) => (n == null ? null : Math.round(n * 10 ** d) / 10 ** d);
const hours = (s: number | null) => (s == null ? null : round(s / 3600, 2));
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Formato AAAA-MM-DD");

async function nutritionDays(sb: SupabaseClient, from: string, to: string) {
  const [{ data: meals }, { data: burn }, plan] = await Promise.all([
    sb.from("meals").select("id, eaten_on, meal_type, description, estimated, kcal, protein_g, carbs_g, fat_g, notes")
      .gte("eaten_on", from).lte("eaten_on", to).order("eaten_on").order("created_at"),
    sb.from("garmin_daily").select("day, kcal_total").gte("day", from).lte("day", to),
    loadPlan(sb),
  ]);
  const nut = await nutritionContext(sb, todayISO(), plan.week);
  const days: Record<string, { comidas: unknown[]; total: Record<string, number>; objetivo: unknown; gasto_garmin_kcal?: number | null; balance_kcal?: number | null }> = {};
  for (const m of meals ?? []) {
    const d = (days[m.eaten_on] ??= { comidas: [], total: { kcal: 0, grasas_g: 0, carbos_g: 0, proteinas_g: 0, kcal_estimadas: 0 }, objetivo: null });
    d.comidas.push({
      id: m.id, tipo: m.meal_type, descripcion: m.description, estimada: !!m.estimated, kcal: toNum(m.kcal), grasas_g: toNum(m.fat_g),
      carbos_g: toNum(m.carbs_g), proteinas_g: toNum(m.protein_g), notas: m.notes,
    });
    d.total.kcal += toNum(m.kcal) ?? 0; d.total.proteinas_g += toNum(m.protein_g) ?? 0;
    d.total.carbos_g += toNum(m.carbs_g) ?? 0; d.total.grasas_g += toNum(m.fat_g) ?? 0;
    if (m.estimated) d.total.kcal_estimadas += toNum(m.kcal) ?? 0;
  }
  for (const [date, d] of Object.entries(days)) {
    const t = nut.forDate(date);
    d.objetivo = { tipo_de_dia: t.kind, kcal: t.kcal, grasas_g: t.f, carbos_g: t.c, proteinas_g: t.p };
    for (const k of Object.keys(d.total)) d.total[k] = Math.round(d.total[k]);
    const g = toNum((burn ?? []).find((x) => x.day === date)?.kcal_total);
    d.gasto_garmin_kcal = g;
    d.balance_kcal = g == null ? null : d.total.kcal - Math.round(g);
  }
  const t = { plan: nut.plan };
  return {
    days,
    reglas: {
      kcal_dia_entreno: t.plan.kcalTrain, kcal_dia_descanso: t.plan.kcalRest,
      proteinas: `${t.plan.protPerKg} g/kg del peso actual (${nut.weight ? round(nut.weight) : "?"} kg)`,
      grasas: `${t.plan.fatG} g (piso ${t.plan.fatMinPerKg} g/kg)`, carbos: "completan las calorías",
      tipo_de_dia: "sale del plan semanal: descanso → objetivo de descanso; cualquier otro → entreno",
      dia_de_comida: "lo comido hasta las 4:00 cuenta para el día anterior",
    },
  };
}

export function registerTools(server: McpServer, sb: SupabaseClient) {
  // ───────────── Lectura ─────────────
  server.registerTool("resumen_de_hoy", {
    title: "Resumen de hoy",
    description: "Lo más importante del día: fase del plan, qué entrenamiento toca (con pesos sugeridos), cómo viene la recuperación (sueño, HRV, FC en reposo), lo comido hoy contra el objetivo, el peso reciente y los próximos objetivos. Usalo al empezar una charla.",
    annotations: { readOnlyHint: true },
  }, async () => {
    const today = todayISO();
    const foodDay = foodDayISO();
    const [plan, gym, rec, nut, { data: w }, { data: ck }, { data: gToday }] = await Promise.all([
      loadPlan(sb), loadGym(sb), loadRecovery(sb, addDays(today, -40)), nutritionDays(sb, foodDay, foodDay),
      sb.from("weigh_ins").select("measured_on, measured_at, created_at, weight_kg").order("measured_on", { ascending: false }).limit(15),
      sb.from("daily_checkins").select("day, rpe, hunger, mood, energy, notes").eq("day", today).maybeSingle(),
      sb.from("garmin_daily").select("steps, steps_goal, kcal_total").eq("day", today).maybeSingle(),
    ]);
    const phase = phaseOn(plan.phases, today);
    const ready = readiness(rec, today);
    const adj = kindForToday(phase?.kind ?? "progresion", ready?.verdict.level);
    const kind = adj.kind;
    const [evRaw, ovToday] = await Promise.all([loadEvents(sb, today, today), loadOverrides(sb, today, today)]);
    const evToday = occurrences(evRaw, today, today);
    const eff = effectiveDay(plan.week, evToday, today, ovToday);
    const dayPlan = plan.week[weekdayOf(today)] || eff.overridden || eff.moved ? { kind: eff.kind, label: eff.label, routineId: eff.routineId } : null;
    const routine = plan.routines.find((r) => r.id === dayPlan?.routineId);
    return ok({
      hoy: `${DAY_NAMES[weekdayOf(today)]} ${today}`,
      fase: phase ? { nombre: phase.name, tipo: PHASE_KINDS[phase.kind].label, semana: phaseWeek(phase, today), hasta: phase.end, objetivo: phase.goal } : null,
      proxima_fase: nextPhase(plan.phases, today)?.name ?? null,
      plan_de_hoy: dayPlan ? {
        tipo: dayPlan.kind, detalle: dayPlan.label, rutina: routine?.name ?? null, ajuste_por_recuperacion: adj.note,
        ejercicios: routine?.exercises.map((e) => {
          const s = suggest(e, gym.sessions, gym.catalog, kind, today);
          return { ejercicio: exerciseLabel(e, gym.catalog), plan: scheme(e), ultima_vez: s.last ? `${s.last.date}: ${s.last.text}` : null, te_toca: s.target, por_que: s.why };
        }) ?? [],
      } : null,
      ya_entreno_hoy: gym.sessions.filter((s) => s.date === today).map((s) => routineFor(s, plan.routines)?.routine.name ?? s.name),
      reacomodado: eff.moved ? `Se movió acá desde el ${eff.movedFrom}` : null,
      eventos_de_hoy: evToday.map((e) => ({ titulo: e.title, tipo: e.kind, hora: e.time, reemplaza_el_plan: e.replacesPlan })),
      dia_de_descanso: dayPlan?.kind === "descanso",
      recuperacion: dayPlan?.kind === "descanso" && ready
        ? { veredicto: "Día de descanso", explicacion: `No toca entrenar. Recuperación: ${ready.verdict.title.toLowerCase()}.`, senales: ready.signals.map((s) => `${s.label}: ${s.text}`) }
        : ready ? { veredicto: ready.verdict.title, explicacion: ready.verdict.text, senales: ready.signals.map((s) => `${s.label}: ${s.text}`) } : "Todavía no hay datos de anoche de Garmin.",
      comidas_de_hoy: { dia_de_comida: foodDay, ...(nut.days[foodDay] ?? { comidas: [], total: null }) },
      objetivo_de_hoy: (() => { const t = nut.days[foodDay]?.objetivo; return t ?? null; })(),
      pasos_y_gasto_de_hoy: gToday ? { pasos: gToday.steps, meta_de_pasos: gToday.steps_goal, gasto_kcal_hasta_ahora: gToday.kcal_total } : null,
      checkin_de_hoy: ck ? { energia: ck.energy, animo: ck.mood, hambre: ck.hunger, esfuerzo_rpe: ck.rpe, nota: ck.notes, escala: "1 a 5; en hambre, 5 = mucha" } : "Todavía no hizo el check-in de hoy (se puede cargar con registrar_checkin).",
      pesajes_recientes: dailyWeights(w ?? []).reverse().slice(0, 5).map((r) => ({ fecha: r.measured_on, hora: r.measured_at, peso_kg: round(toNum(r.weight_kg)) })),
      proximos_objetivos: plan.goals.filter((g) => !g.done && (!g.due || g.due >= today)).slice(0, 5).map((g) => ({ objetivo: g.title, fecha: g.due, detalle: g.detail })),
    });
  });

  server.registerTool("ver_comidas", {
    title: "Ver comidas",
    description: "Comidas registradas entre dos fechas (inclusive), con totales por día, el objetivo de ese día (según sea de entreno o de descanso en el plan) y el balance contra el gasto de Garmin. Las comidas con estimada=true se marcan con ~. Cada comida trae su id (sirve para corregirla o borrarla).",
    inputSchema: { desde: isoDate.optional().describe("AAAA-MM-DD. Por defecto, hace 6 días."), hasta: isoDate.optional().describe("AAAA-MM-DD. Por defecto, hoy.") },
    annotations: { readOnlyHint: true },
  }, async ({ desde, hasta }) => {
    const to = hasta ?? foodDayISO();
    const { days, reglas } = await nutritionDays(sb, desde ?? addDays(to, -6), to);
    return ok({ dias: days, como_se_calcula_el_objetivo: reglas });
  });

  server.registerTool("ver_cuerpo", {
    title: "Ver peso y composición corporal",
    description: "Pesajes de la balanza (un valor por día: el primero de la mañana) y estudios de antropometría ISAK con sus porcentajes calculados. La composición corporal se juzga SOLO por ISAK (suma de 6 pliegues y masa grasa); el % de grasa/músculo/visceral de la balanza es una estimación ruidosa: no saques conclusiones de eso.",
    inputSchema: { dias: z.number().int().min(1).max(730).optional().describe("Cuántos días hacia atrás. Por defecto 90.") },
    annotations: { readOnlyHint: true },
  }, async ({ dias }) => {
    const from = addDays(todayISO(), -(dias ?? 90));
    const [{ data: w }, { data: a }] = await Promise.all([
      sb.from("weigh_ins").select("id, measured_on, measured_at, created_at, weight_kg, body_fat_pct, muscle_pct, visceral_fat, notes").gte("measured_on", from).order("measured_on"),
      sb.from("anthropometry").select("*").order("measured_on", { ascending: false }).limit(6),
    ]);
    const isak = (a ?? []).map(({ user_id: _u, created_at: _c, ...r }) => r);
    return ok({
      pesajes_por_dia: dailyWeights(w ?? []).map((r) => ({
        id: r.id, fecha: r.measured_on, hora: r.measured_at, peso_kg: round(toNum(r.weight_kg)), notas: r.notes,
        balanza_estimacion_ruidosa: { grasa_pct: toNum(r.body_fat_pct), musculo_pct: toNum(r.muscle_pct), grasa_visceral: toNum(r.visceral_fat) },
      })),
      antropometria_isak: isak.map((r, i) => ({ ...r, calculado: isakDerived(r, isak[i + 1]) })),
    });
  });

  server.registerTool("ver_entrenamientos", {
    title: "Ver entrenamientos",
    description: "Actividades de CARDIO de Strava (carrera, bici, caminata, etc.; la fuerza/gimnasio está en ver_gimnasio) con distancia, tiempo, ritmo, frecuencia cardíaca y esfuerzo relativo, y totales por semana (lunes a domingo).",
    inputSchema: { dias: z.number().int().min(1).max(365).optional().describe("Cuántos días hacia atrás. Por defecto 28.") },
    annotations: { readOnlyHint: true },
  }, async ({ dias }) => {
    const from = addDays(todayISO(), -(dias ?? 28));
    const { data } = await sb.from("activities")
      .select("id, name, sport_type, workout_type, start_date_local, distance_m, moving_time_s, elevation_gain_m, average_speed_mps, average_heartrate, max_heartrate, suffer_score")
      .gte("start_date_local", from).order("start_date_local");
    const cardio = (data ?? []).filter((a) => !isStrength(a.sport_type));
    const acts = cardio.map((a) => ({
      fecha: String(a.start_date_local).slice(0, 16).replace("T", " "), nombre: a.name, deporte: sportLabel(a.sport_type),
      km: round((toNum(a.distance_m) ?? 0) / 1000, 2), minutos: round((a.moving_time_s ?? 0) / 60, 0),
      ritmo_min_km: /Run/.test(a.sport_type ?? "") ? fmtPace(toNum(a.average_speed_mps)) : null,
      desnivel_m: toNum(a.elevation_gain_m), fc_media: toNum(a.average_heartrate), fc_max: toNum(a.max_heartrate),
      esfuerzo_relativo: toNum(a.suffer_score), tipo: a.workout_type === 1 ? "competencia" : a.workout_type === 2 ? "fondo largo" : null,
    }));
    const weeks: Record<string, { sesiones: number; km_carrera: number; horas: number }> = {};
    for (const a of cardio) {
      const w = (weeks[weekStart(String(a.start_date_local).slice(0, 10))] ??= { sesiones: 0, km_carrera: 0, horas: 0 });
      w.sesiones++; w.horas += (a.moving_time_s ?? 0) / 3600;
      if (/Run/.test(a.sport_type ?? "")) w.km_carrera += (toNum(a.distance_m) ?? 0) / 1000;
    }
    for (const w of Object.values(weeks)) { w.km_carrera = round(w.km_carrera)!; w.horas = round(w.horas)!; }
    return ok({ semanas: weeks, actividades: acts });
  });

  server.registerTool("ver_gimnasio", {
    title: "Ver sesiones de gimnasio",
    description: "Sesiones de fuerza con la rutina que fue, cada ejercicio con sus series (kg × repeticiones) y las series por grupo muscular del período.",
    inputSchema: { dias: z.number().int().min(1).max(365).optional().describe("Cuántos días hacia atrás. Por defecto 14.") },
    annotations: { readOnlyHint: true },
  }, async ({ dias }) => {
    const from = addDays(todayISO(), -(dias ?? 14));
    const [{ sessions, catalog }, plan] = await Promise.all([loadGym(sb), loadPlan(sb)]);
    const list = sessions.filter((s) => s.date >= from).sort((a, b) => a.date.localeCompare(b.date));
    const muscles = setsByMuscle(list, catalog).byMuscle;
    return ok({
      series_por_musculo: Object.fromEntries(Object.entries(muscles).map(([m, n]) => [MUSCLE_ES[m] ?? m, round(n)])),
      sesiones: list.map((s) => {
        const groups = new Map<string, typeof s.sets>();
        for (const x of s.sets) groups.set(x.exercise, [...(groups.get(x.exercise) ?? []), x]);
        return {
          id: s.id, fecha: `${s.date} ${s.time}`, rutina: routineFor(s, plan.routines)?.routine.name ?? null, duracion_min: s.durationS ? Math.round(s.durationS / 60) : null,
          fc_media: s.avgHr, volumen_kg: Math.round(s.volume), nombres_revisados: s.reviewed,
          ejercicios: [...groups].map(([n, sets]) => ({ ejercicio: catalog.label(n), series: setsText(sets) })),
        };
      }),
    });
  });

  server.registerTool("ver_progreso_ejercicio", {
    title: "Ver progreso de un ejercicio",
    description: "Historial completo de un ejercicio, sesión por sesión: series, peso máximo, 1RM estimado y volumen. Aceptá el nombre en castellano o en inglés (ej. 'Press de banca' o 'Bench Press').",
    inputSchema: { ejercicio: z.string().min(2) },
    annotations: { readOnlyHint: true },
  }, async ({ ejercicio }) => {
    const { sessions, catalog } = await loadGym(sb);
    const q = ejercicio.toLowerCase();
    const opts = catalog.options();
    const hit = opts.find((o) => o.value.toLowerCase() === q || o.label.toLowerCase() === q)
      ?? opts.find((o) => o.value.toLowerCase().includes(q) || o.label.toLowerCase().includes(q));
    if (!hit) return fail(`No encontré "${ejercicio}". Algunos nombres válidos: ${opts.slice(0, 40).map((o) => o.label).join(", ")}…`);
    const h = exerciseHistory(sessions, hit.value);
    return ok({
      ejercicio: hit.label, nombre_original: hit.value,
      historial: h.map((x) => ({ fecha: x.date, series: setsText(x.sets), peso_max_kg: x.topWeight || null, reps_con_peso_max: x.topReps, rm_estimado_kg: round(x.e1rm), volumen_kg: Math.round(x.volume) })),
    });
  });

  server.registerTool("ver_recuperacion", {
    title: "Ver recuperación",
    description: "Datos diarios de Garmin: horas y puntaje de sueño (con fases), HRV de la noche y su rango normal, FC en reposo, Body Battery, estrés y pasos. Incluye el veredicto de hoy.",
    inputSchema: { dias: z.number().int().min(1).max(365).optional().describe("Cuántos días hacia atrás. Por defecto 14.") },
    annotations: { readOnlyHint: true },
  }, async ({ dias }) => {
    const today = todayISO();
    const rec = await loadRecovery(sb, addDays(today, -Math.max(dias ?? 14, 31)));
    const ready = readiness(rec, today);
    return ok({
      hoy: ready ? { veredicto: ready.verdict.title, senales: ready.signals.map((s) => `${s.label}: ${s.text}`) } : null,
      dias: rec.filter((d) => d.date >= addDays(today, -(dias ?? 14))).map((d) => ({
        fecha: d.date, sueno_h: hours(d.sleepS), profundo_h: hours(d.deepS), rem_h: hours(d.remS), puntaje_sueno: d.sleepScore,
        hrv: d.hrv, hrv_prom_semana: d.hrvWeek, hrv_rango: d.hrvLow && d.hrvHigh ? `${d.hrvLow}-${d.hrvHigh}` : null,
        estado_hrv: d.hrvStatus ? HRV_STATUS[d.hrvStatus] ?? d.hrvStatus : null, fc_reposo: d.rhr,
        body_battery_max: d.bbHigh, body_battery_min: d.bbLow, estres: d.stress, pasos: d.steps,
      })),
    });
  });

  server.registerTool("ver_plan", {
    title: "Ver plan de entrenamiento",
    description: "Fases del plan (periodización), semana tipo, rutinas, ejercicios y objetivos, cada uno con su id (sirve para editarlos). Incluye rutinas con sus ejercicios (series × repeticiones, peso de referencia) y lo que toca la próxima vez en cada ejercicio, y los objetivos con fecha.",
    annotations: { readOnlyHint: true },
  }, async () => {
    const today = todayISO();
    const [plan, gym] = await Promise.all([loadPlan(sb), loadGym(sb)]);
    const kind = phaseOn(plan.phases, today)?.kind ?? "progresion";
    return ok({
      fase_actual: phaseOn(plan.phases, today)?.name ?? null,
      fases: plan.phases.map((p) => ({ id: p.id, nombre: p.name, tipo: PHASE_KINDS[p.kind].label, desde: p.start, hasta: p.end, objetivo: p.goal })),
      semana_tipo: [1, 2, 3, 4, 5, 6, 0].map((wd) => {
        const d = plan.week[wd];
        return { dia: DAY_NAMES[wd], tipo: d?.kind ?? "sin definir", rutina: plan.routines.find((r) => r.id === d?.routineId)?.name ?? null, detalle: d?.label ?? null };
      }),
      rutinas: plan.routines.map((r) => ({
        id: r.id, rutina: r.name, notas: r.notes,
        ejercicios: r.exercises.map((e) => {
          const s = suggest(e, gym.sessions, gym.catalog, kind, today);
          return { id: e.id, ejercicio: exerciseLabel(e, gym.catalog), plan: scheme(e), peso_ref_kg: e.target, notas: e.notes, ultima_vez: s.last ? `${s.last.date}: ${s.last.text}` : null, te_toca: s.target };
        }),
      })),
      objetivos: plan.goals.map((g) => ({ id: g.id, objetivo: g.title, fecha: g.due, detalle: g.detail, cumplido: g.done })),
    });
  });

  // ───────────── Carga ─────────────
  server.registerTool("ver_carga", {
    title: "Ver carga de entrenamiento",
    description: "Carga de entrenamiento (Esfuerzo relativo de Strava, sale del pulso): ACWR (carga de 7 días ÷ promedio semanal de 28 días; 0,8–1,3 es el punto justo, más de 1,5 es riesgo), estado físico (42 días), fatiga (7 días) y forma, día por día y por semana. Ojo: el gimnasio suma poca carga porque el pulso sube poco.",
    inputSchema: { dias: z.number().int().min(7).max(365).optional().describe("Cuántos días mostrar día por día (por defecto 28).") },
    annotations: { readOnlyHint: true },
  }, async (a) => {
    const today = todayISO();
    const acts = await loadActivities(sb);
    const s = loadSeries(acts, today);
    const now = s.at(-1);
    if (!now) return ok({ aviso: "No hay actividades de Strava." });
    const n = a.dias ?? 28;
    return ok({
      hoy: { acwr: round(now.acwr, 2), zona: acwrZone(now.acwr)?.label ?? null, carga_7_dias: Math.round(now.acute), promedio_semanal_28_dias: round(now.chronic, 0),
        estado_fisico: round(now.ctl, 0), fatiga: round(now.atl, 0), forma: round(now.tsb, 0), forma_zona: formZone(now.tsb, now.ctl).label },
      por_dia: s.slice(-n).map((d) => ({ fecha: d.date, carga: Math.round(d.load), acwr: round(d.acwr, 2), estado_fisico: round(d.ctl, 0), fatiga: round(d.atl, 0), forma: round(d.tsb, 0) })),
      actividades: acts.filter((x) => x.date > addDays(today, -n)).map((x) => ({ fecha: x.date, deporte: sportLabel(x.sport), nombre: x.name, minutos: Math.round(x.minutes), km: round(x.km, 1), carga: x.load, estimada: x.estimated })),
    });
  });

  server.registerTool("ver_informe_semanal", {
    title: "Ver informe semanal",
    description: "Informe de una semana (lunes a domingo): entrenamiento y carga, gimnasio (series por grupo, récords), alimentación vs objetivo, peso, recuperación, conclusiones automáticas y lo que viene la semana siguiente. Comparado con la semana anterior.",
    inputSchema: { semana: isoDate.optional().describe("Cualquier día de la semana a informar. Por defecto, la última semana completa.") },
    annotations: { readOnlyHint: true },
  }, async (a) => {
    const today = todayISO();
    const start = a.semana ? weekStart(a.semana) : addDays(weekStart(today), -7);
    if (start > today) return fail("Esa semana todavía no empezó.");
    return ok(await weeklyReport(sb, start, today));
  });

  server.registerTool("cargar_comida", {
    title: "Cargar comida",
    description: "Registra una comida. Si el usuario no da calorías ni macros, estimalos vos a partir de lo que comió (y aclaráselo) y mandá estimada=true. Antes de cargar, mostrale el resumen.",
    inputSchema: {
      tipo: z.enum(MEAL_VALUES).describe("desayuno, colacion, almuerzo, pre_entreno, post_entreno, merienda o cena"),
      descripcion: z.string().min(1).max(500),
      fecha: isoDate.optional().describe("AAAA-MM-DD. Por defecto, hoy (hora de Argentina; lo comido hasta las 4:00 cuenta para el día anterior)."),
      estimada: z.boolean().optional().describe("true si las calorías/macros los estimaste vos (no los midió el usuario). Se marca con ~ en la app."),
      kcal: z.number().min(0).max(10000).optional(),
      grasas_g: z.number().min(0).max(1000).optional(),
      carbos_g: z.number().min(0).max(2000).optional(),
      proteinas_g: z.number().min(0).max(1000).optional(),
      notas: z.string().max(500).optional(),
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
  }, async (a) => {
    const { data, error } = await sb.from("meals").insert({
      eaten_on: a.fecha ?? foodDayISO(), meal_type: a.tipo, description: a.descripcion, kcal: a.kcal ?? null, estimated: a.estimada ?? false,
      protein_g: a.proteinas_g ?? null, carbs_g: a.carbos_g ?? null, fat_g: a.grasas_g ?? null, notes: a.notas ?? null,
    }).select("id, eaten_on").single();
    if (error) return fail(`No se pudo guardar: ${error.message}`);
    return ok({ guardado: true, id: data.id, fecha: data.eaten_on });
  });

  server.registerTool("cargar_pesaje", {
    title: "Cargar pesaje",
    description: "Registra un pesaje de la balanza (peso y, si los tiene, % grasa, % músculo y grasa visceral).",
    inputSchema: {
      peso_kg: z.number().min(20).max(300),
      fecha: isoDate.optional().describe("AAAA-MM-DD. Por defecto, hoy."),
      hora: z.string().regex(/^\d{2}:\d{2}$/).optional().describe("HH:MM. Por defecto, ahora. Si hay varios pesajes en un día, cuenta el primero de la mañana."),
      grasa_pct: z.number().min(2).max(70).optional(),
      musculo_pct: z.number().min(5).max(70).optional(),
      grasa_visceral: z.number().min(1).max(30).optional(),
      notas: z.string().max(500).optional(),
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
  }, async (a) => {
    const { data, error } = await sb.from("weigh_ins").insert({
      measured_on: a.fecha ?? todayISO(), measured_at: a.hora ?? (a.fecha && a.fecha !== todayISO() ? null : nowTimeAR()), weight_kg: a.peso_kg, body_fat_pct: a.grasa_pct ?? null,
      muscle_pct: a.musculo_pct ?? null, visceral_fat: a.grasa_visceral ?? null, notes: a.notas ?? null,
    }).select("id, measured_on").single();
    if (error) return fail(`No se pudo guardar: ${error.message}`);
    return ok({ guardado: true, id: data.id, fecha: data.measured_on });
  });

  server.registerTool("registrar_checkin", {
    title: "Registrar check-in del día",
    description: "Guarda cómo se siente el usuario, de 1 a 5: energía (5 = a full), ánimo (5 = excelente), hambre (5 = mucha) y esfuerzo percibido del entreno (RPE, 5 = al máximo). Si ya había un check-in ese día, lo reemplaza con los valores que mandes.",
    inputSchema: {
      fecha: isoDate.optional().describe("AAAA-MM-DD. Por defecto, hoy."),
      energia: z.number().int().min(1).max(5).optional(), animo: z.number().int().min(1).max(5).optional(),
      hambre: z.number().int().min(1).max(5).optional(), esfuerzo_rpe: z.number().int().min(1).max(5).optional(),
      nota: z.string().max(500).optional(),
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
  }, async (a) => {
    if ([a.energia, a.animo, a.hambre, a.esfuerzo_rpe, a.nota].every((v) => v == null)) return fail("Mandá al menos un valor.");
    const row = { day: a.fecha ?? todayISO(), energy: a.energia ?? null, mood: a.animo ?? null, hunger: a.hambre ?? null, rpe: a.esfuerzo_rpe ?? null, notes: a.nota ?? null, updated_at: new Date().toISOString() };
    const { error } = await sb.from("daily_checkins").upsert(row, { onConflict: "user_id,day" });
    if (error) return fail(`No se pudo guardar: ${error.message}`);
    return ok({ guardado: true, fecha: row.day });
  });

  server.registerTool("corregir_comida", {
    title: "Corregir comida",
    description: "Cambia datos de una comida ya cargada (usá el id que devuelve ver_comidas). Solo se cambian los campos que mandes.",
    inputSchema: {
      id: z.string().uuid(),
      tipo: z.enum(MEAL_VALUES).optional(), descripcion: z.string().min(1).max(500).optional(), fecha: isoDate.optional(),
      kcal: z.number().min(0).max(10000).optional(), grasas_g: z.number().min(0).max(1000).optional(),
      carbos_g: z.number().min(0).max(2000).optional(), proteinas_g: z.number().min(0).max(1000).optional(), notas: z.string().max(500).optional(),
      estimada: z.boolean().optional(),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
  }, async (a) => {
    const row: Record<string, unknown> = {};
    if (a.tipo) row.meal_type = a.tipo;
    if (a.descripcion) row.description = a.descripcion;
    if (a.fecha) row.eaten_on = a.fecha;
    if (a.kcal != null) row.kcal = a.kcal;
    if (a.proteinas_g != null) row.protein_g = a.proteinas_g;
    if (a.carbos_g != null) row.carbs_g = a.carbos_g;
    if (a.grasas_g != null) row.fat_g = a.grasas_g;
    if (a.notas != null) row.notes = a.notas;
    if (a.estimada != null) row.estimated = a.estimada;
    if (!Object.keys(row).length) return fail("No mandaste nada para cambiar.");
    const { data, error } = await sb.from("meals").update(row).eq("id", a.id).select("id");
    if (error) return fail(`No se pudo guardar: ${error.message}`);
    if (!data?.length) return fail("No encontré esa comida.");
    return ok({ corregido: true });
  });

  server.registerTool("borrar_registro", {
    title: "Borrar comida o pesaje",
    description: "Borra una comida o un pesaje cargado por error. Confirmalo con el usuario antes.",
    inputSchema: { tipo: z.enum(["comida", "pesaje"]), id: z.string().uuid() },
    annotations: { readOnlyHint: false, destructiveHint: true },
  }, async ({ tipo, id }) => {
    const { data, error } = await sb.from(tipo === "comida" ? "meals" : "weigh_ins").delete().eq("id", id).select("id");
    if (error) return fail(`No se pudo borrar: ${error.message}`);
    if (!data?.length) return fail("No encontré ese registro.");
    return ok({ borrado: true });
  });
}
