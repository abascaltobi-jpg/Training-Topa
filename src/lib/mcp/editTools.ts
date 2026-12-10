// Herramientas para que el entrenador edite el plan: rutinas, ejercicios, semana tipo, fases y objetivos.
// Igual que las de lectura, corren con tu permiso (RLS): solo tocan lo tuyo.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { Catalog, type CatalogRow } from "@/lib/gym";
import { addDays, todayISO } from "@/lib/format";
import { loadEvents, occurrences } from "@/lib/events";

const PHASES = ["progresion", "fuerte", "descarga", "taper", "mantenimiento"] as const;
const DAYS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Formato AAAA-MM-DD");
const uuid = z.string().uuid();

const ok = (data: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(data, null, 1) }] });
const fail = (msg: string) => ({ content: [{ type: "text" as const, text: msg }], isError: true });
const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();

/** Busca una rutina por id o por nombre (sin importar mayúsculas ni tildes). */
async function findRoutine(sb: SupabaseClient, ref: string) {
  const { data } = await sb.from("routines").select("id, name");
  const list = data ?? [];
  return list.find((r) => r.id === ref) ?? list.find((r) => plain(r.name) === plain(ref)) ?? null;
}
async function routineNames(sb: SupabaseClient) {
  const { data } = await sb.from("routines").select("name").order("sort");
  return (data ?? []).map((r) => r.name).join(", ") || "(ninguna)";
}

/** Busca un ejercicio en el catálogo por nombre en castellano o en inglés. */
async function findExercise(sb: SupabaseClient, name: string) {
  const { data } = await sb.from("exercise_catalog").select("name, name_es, muscle_groups");
  const opts = new Catalog((data ?? []) as CatalogRow[]).options();
  const q = plain(name);
  return opts.find((o) => plain(o.value) === q || plain(o.label) === q)
    ?? opts.find((o) => plain(o.label).includes(q) || plain(o.value).includes(q)) ?? null;
}

/** Esquema del ejercicio (series, repeticiones, peso) que se comparte entre agregar y editar. */
const schemeShape = {
  series: z.number().int().min(1).max(20).optional(),
  reps_min: z.number().int().min(1).max(100).optional().describe("Repeticiones mínimas del rango. Sin valor = al máximo."),
  reps_max: z.number().int().min(1).max(100).optional().describe("Repeticiones máximas del rango (igual a reps_min si es fijo)."),
  peso_ref_kg: z.number().min(0).max(500).optional().describe("Peso de referencia (por mancuerna si son mancuernas)."),
  notas: z.string().max(500).optional(),
};

export function registerEditTools(server: McpServer, sb: SupabaseClient) {
  const write = { readOnlyHint: false, destructiveHint: false };

  // ───────────── Rutinas ─────────────
  server.registerTool("crear_rutina", {
    title: "Crear rutina",
    description: "Crea una rutina nueva (vacía). Después agregale ejercicios con agregar_ejercicio y asignale un día con configurar_dia.",
    inputSchema: { nombre: z.string().min(1).max(80), notas: z.string().max(500).optional() },
    annotations: write,
  }, async ({ nombre, notas }) => {
    if (await findRoutine(sb, nombre)) return fail(`Ya existe una rutina "${nombre}".`);
    const { count } = await sb.from("routines").select("id", { count: "exact", head: true });
    const { data, error } = await sb.from("routines").insert({ name: nombre, notes: notas ?? null, sort: count ?? 0 }).select("id").single();
    if (error) return fail(`No se pudo guardar: ${error.message}`);
    return ok({ creada: true, id: data.id });
  });

  server.registerTool("editar_rutina", {
    title: "Editar rutina",
    description: "Cambia el nombre o las notas de una rutina.",
    inputSchema: { rutina: z.string().describe("Nombre o id de la rutina"), nombre: z.string().min(1).max(80).optional(), notas: z.string().max(500).optional() },
    annotations: { ...write, idempotentHint: true },
  }, async ({ rutina, nombre, notas }) => {
    const r = await findRoutine(sb, rutina);
    if (!r) return fail(`No encontré la rutina "${rutina}". Hay: ${await routineNames(sb)}.`);
    const row: Record<string, unknown> = {};
    if (nombre) row.name = nombre;
    if (notas !== undefined) row.notes = notas || null;
    if (!Object.keys(row).length) return fail("No mandaste nada para cambiar.");
    const { error } = await sb.from("routines").update(row).eq("id", r.id);
    return error ? fail(`No se pudo guardar: ${error.message}`) : ok({ editada: true });
  });

  server.registerTool("borrar_rutina", {
    title: "Borrar rutina",
    description: "Borra una rutina con todos sus ejercicios. Las sesiones ya hechas no se borran (quedan sin rutina). Confirmalo con el usuario antes.",
    inputSchema: { rutina: z.string().describe("Nombre o id de la rutina") },
    annotations: { readOnlyHint: false, destructiveHint: true },
  }, async ({ rutina }) => {
    const r = await findRoutine(sb, rutina);
    if (!r) return fail(`No encontré la rutina "${rutina}". Hay: ${await routineNames(sb)}.`);
    const { error } = await sb.from("routines").delete().eq("id", r.id);
    return error ? fail(`No se pudo borrar: ${error.message}`) : ok({ borrada: r.name });
  });

  // ───────────── Ejercicios de una rutina ─────────────
  server.registerTool("agregar_ejercicio", {
    title: "Agregar ejercicio a una rutina",
    description: "Agrega un ejercicio al final de una rutina (o en la posición que digas). Buscalo por nombre en castellano o inglés en el catálogo: así la app conoce su historial y los músculos. Si no está en el catálogo, se guarda con el nombre que des, pero sin historial.",
    inputSchema: {
      rutina: z.string().describe("Nombre o id de la rutina"),
      ejercicio: z.string().min(2).describe("Ej. 'Press de banca', 'Lateral Raise'"),
      nombre_propio: z.string().max(80).optional().describe("Cómo lo querés ver, si es distinto del catálogo"),
      posicion: z.number().int().min(1).max(50).optional().describe("1 = primero. Por defecto, al final."),
      ...schemeShape,
    },
    annotations: write,
  }, async (a) => {
    const r = await findRoutine(sb, a.rutina);
    if (!r) return fail(`No encontré la rutina "${a.rutina}". Hay: ${await routineNames(sb)}.`);
    const hit = await findExercise(sb, a.ejercicio);
    if (a.reps_min && a.reps_max && a.reps_max < a.reps_min) return fail("reps_max no puede ser menor que reps_min.");
    const { data: list } = await sb.from("routine_exercises").select("id, position").eq("routine_id", r.id).order("position");
    const n = (list ?? []).length;
    const pos = a.posicion ? Math.min(a.posicion - 1, n) : n;
    // Correr los que quedan después
    await Promise.all((list ?? []).slice(pos).map((x, i) => sb.from("routine_exercises").update({ position: pos + i + 1 }).eq("id", x.id)));
    const { data, error } = await sb.from("routine_exercises").insert({
      routine_id: r.id, position: pos, exercise: hit?.value ?? null,
      label: a.nombre_propio ?? (hit ? null : a.ejercicio),
      sets: a.series ?? null, reps_min: a.reps_min ?? null, reps_max: a.reps_max ?? a.reps_min ?? null,
      target_weight_kg: a.peso_ref_kg ?? null, notes: a.notas ?? null,
    }).select("id").single();
    if (error) return fail(`No se pudo guardar: ${error.message}`);
    return ok({
      agregado: true, id: data.id, rutina: r.name, posicion: pos + 1,
      ejercicio: hit ? `${hit.label} (${hit.value})` : a.ejercicio,
      aviso: hit ? undefined : "No está en el catálogo: se guardó con ese nombre, pero la app no va a tener su historial ni sus músculos.",
    });
  });

  server.registerTool("editar_ejercicio", {
    title: "Editar ejercicio de una rutina",
    description: "Cambia el esquema (series, repeticiones, peso de referencia, notas), el nombre o la posición de un ejercicio de una rutina. Usá el id que da ver_plan. Solo cambia lo que mandes.",
    inputSchema: {
      id: uuid, ejercicio: z.string().min(2).optional().describe("Cambiarlo por otro ejercicio del catálogo"),
      nombre_propio: z.string().max(80).optional(), posicion: z.number().int().min(1).max(50).optional(), ...schemeShape,
    },
    annotations: { ...write, idempotentHint: true },
  }, async (a) => {
    const { data: me } = await sb.from("routine_exercises").select("id, routine_id, reps_min, reps_max").eq("id", a.id).maybeSingle();
    if (!me) return fail("No encontré ese ejercicio. Mirá los ids con ver_plan.");
    const row: Record<string, unknown> = {};
    if (a.ejercicio) {
      const hit = await findExercise(sb, a.ejercicio);
      if (!hit) return fail(`"${a.ejercicio}" no está en el catálogo. Si querés un nombre libre, usá nombre_propio.`);
      row.exercise = hit.value;
    }
    if (a.nombre_propio !== undefined) row.label = a.nombre_propio || null;
    if (a.series !== undefined) row.sets = a.series;
    if (a.reps_min !== undefined) row.reps_min = a.reps_min;
    if (a.reps_max !== undefined) row.reps_max = a.reps_max;
    if (a.peso_ref_kg !== undefined) row.target_weight_kg = a.peso_ref_kg;
    if (a.notas !== undefined) row.notes = a.notas || null;
    const rMin = (row.reps_min ?? me.reps_min) as number | null, rMax = (row.reps_max ?? me.reps_max) as number | null;
    if (rMin != null && rMax != null && rMax < rMin) return fail("reps_max no puede ser menor que reps_min.");
    if (Object.keys(row).length) {
      const { error } = await sb.from("routine_exercises").update(row).eq("id", a.id);
      if (error) return fail(`No se pudo guardar: ${error.message}`);
    }
    if (a.posicion) {
      const { data: list } = await sb.from("routine_exercises").select("id").eq("routine_id", me.routine_id).order("position").order("id");
      const ids = (list ?? []).map((x) => x.id).filter((x) => x !== a.id);
      ids.splice(Math.min(a.posicion - 1, ids.length), 0, a.id);
      await Promise.all(ids.map((x, i) => sb.from("routine_exercises").update({ position: i }).eq("id", x)));
    } else if (!Object.keys(row).length) return fail("No mandaste nada para cambiar.");
    return ok({ editado: true });
  });

  server.registerTool("quitar_ejercicio", {
    title: "Quitar ejercicio de una rutina",
    description: "Saca un ejercicio de una rutina (su historial de sesiones no se toca). Confirmalo con el usuario antes.",
    inputSchema: { id: uuid },
    annotations: { readOnlyHint: false, destructiveHint: true },
  }, async ({ id }) => {
    const { data, error } = await sb.from("routine_exercises").delete().eq("id", id).select("id");
    if (error) return fail(`No se pudo borrar: ${error.message}`);
    return data?.length ? ok({ quitado: true }) : fail("No encontré ese ejercicio.");
  });

  // ───────────── Semana tipo ─────────────
  server.registerTool("configurar_dia", {
    title: "Configurar un día de la semana tipo",
    description: "Define qué toca un día de la semana: gimnasio (con su rutina), cardio, descanso u otro, y un detalle (ej. 'Run Z2 30–40 min').",
    inputSchema: {
      dia: z.enum(["lunes", "martes", "miercoles", "miércoles", "jueves", "viernes", "sabado", "sábado", "domingo"]),
      tipo: z.enum(["gym", "cardio", "descanso", "otro"]),
      rutina: z.string().optional().describe("Nombre o id de la rutina (solo si tipo = gym)"),
      detalle: z.string().max(200).optional(),
    },
    annotations: { ...write, idempotentHint: true },
  }, async ({ dia, tipo, rutina, detalle }) => {
    const weekday = DAYS.indexOf(plain(dia));
    let routineId: string | null = null;
    if (tipo === "gym" && rutina) {
      const r = await findRoutine(sb, rutina);
      if (!r) return fail(`No encontré la rutina "${rutina}". Hay: ${await routineNames(sb)}.`);
      routineId = r.id;
    }
    const { error } = await sb.from("week_plan").upsert(
      { weekday, kind: tipo, routine_id: routineId, label: detalle ?? null }, { onConflict: "user_id,weekday" });
    return error ? fail(`No se pudo guardar: ${error.message}`) : ok({ guardado: true, dia, tipo, rutina: rutina ?? null });
  });

  // ───────────── Fases ─────────────
  server.registerTool("agregar_fase", {
    title: "Agregar fase del plan",
    description: "Agrega una fase de periodización. Tipos: progresion (subir de a poco), fuerte (más peso, menos reps), descarga (90 % del peso y mitad de series), taper (menos series antes de competir), mantenimiento (sostener). Las sugerencias de peso de la app cambian según la fase.",
    inputSchema: {
      nombre: z.string().min(1).max(80), tipo: z.enum(PHASES), desde: isoDate, hasta: isoDate,
      objetivo: z.string().max(300).optional(),
    },
    annotations: write,
  }, async (a) => {
    if (a.hasta < a.desde) return fail("La fecha de fin tiene que ser después del inicio.");
    const { data: clash } = await sb.from("training_phases").select("name, start_date, end_date")
      .lte("start_date", a.hasta).gte("end_date", a.desde);
    const { data, error } = await sb.from("training_phases").insert({
      name: a.nombre, kind: a.tipo, start_date: a.desde, end_date: a.hasta, goal: a.objetivo ?? null,
    }).select("id").single();
    if (error) return fail(`No se pudo guardar: ${error.message}`);
    return ok({
      creada: true, id: data.id,
      aviso: clash?.length ? `Se superpone con: ${clash.map((c) => `${c.name} (${c.start_date} a ${c.end_date})`).join(", ")}. Si no querés eso, corregí las fechas.` : undefined,
    });
  });

  server.registerTool("editar_fase", {
    title: "Editar fase del plan",
    description: "Cambia nombre, tipo, fechas u objetivo de una fase (id de ver_plan).",
    inputSchema: {
      id: uuid, nombre: z.string().min(1).max(80).optional(), tipo: z.enum(PHASES).optional(),
      desde: isoDate.optional(), hasta: isoDate.optional(), objetivo: z.string().max(300).optional(),
    },
    annotations: { ...write, idempotentHint: true },
  }, async (a) => {
    const { data: me } = await sb.from("training_phases").select("start_date, end_date").eq("id", a.id).maybeSingle();
    if (!me) return fail("No encontré esa fase.");
    if ((a.hasta ?? me.end_date) < (a.desde ?? me.start_date)) return fail("La fecha de fin tiene que ser después del inicio.");
    const row: Record<string, unknown> = {};
    if (a.nombre) row.name = a.nombre;
    if (a.tipo) row.kind = a.tipo;
    if (a.desde) row.start_date = a.desde;
    if (a.hasta) row.end_date = a.hasta;
    if (a.objetivo !== undefined) row.goal = a.objetivo || null;
    if (!Object.keys(row).length) return fail("No mandaste nada para cambiar.");
    const { error } = await sb.from("training_phases").update(row).eq("id", a.id);
    return error ? fail(`No se pudo guardar: ${error.message}`) : ok({ editada: true });
  });

  server.registerTool("borrar_fase", {
    title: "Borrar fase del plan",
    description: "Borra una fase. Confirmalo con el usuario antes.",
    inputSchema: { id: uuid },
    annotations: { readOnlyHint: false, destructiveHint: true },
  }, async ({ id }) => {
    const { data, error } = await sb.from("training_phases").delete().eq("id", id).select("id");
    if (error) return fail(`No se pudo borrar: ${error.message}`);
    return data?.length ? ok({ borrada: true }) : fail("No encontré esa fase.");
  });

  // ───────────── Objetivos ─────────────
  server.registerTool("agregar_objetivo", {
    title: "Agregar objetivo",
    description: "Agrega un objetivo o competencia, con fecha si la tiene.",
    inputSchema: { titulo: z.string().min(1).max(120), fecha: isoDate.optional(), detalle: z.string().max(500).optional() },
    annotations: write,
  }, async (a) => {
    const { data, error } = await sb.from("goals").insert({ title: a.titulo, due_date: a.fecha ?? null, detail: a.detalle ?? null }).select("id").single();
    return error ? fail(`No se pudo guardar: ${error.message}`) : ok({ creado: true, id: data.id });
  });

  server.registerTool("editar_objetivo", {
    title: "Editar objetivo",
    description: "Marca un objetivo como cumplido (o no) o cambia su nombre, fecha o detalle (id de ver_plan).",
    inputSchema: {
      id: uuid, cumplido: z.boolean().optional(), titulo: z.string().min(1).max(120).optional(),
      fecha: isoDate.nullable().optional().describe("null para dejarlo sin fecha"), detalle: z.string().max(500).optional(),
    },
    annotations: { ...write, idempotentHint: true },
  }, async (a) => {
    const row: Record<string, unknown> = {};
    if (a.cumplido !== undefined) row.done = a.cumplido;
    if (a.titulo) row.title = a.titulo;
    if (a.fecha !== undefined) row.due_date = a.fecha;
    if (a.detalle !== undefined) row.detail = a.detalle || null;
    if (!Object.keys(row).length) return fail("No mandaste nada para cambiar.");
    const { data, error } = await sb.from("goals").update(row).eq("id", a.id).select("id");
    if (error) return fail(`No se pudo guardar: ${error.message}`);
    return data?.length ? ok({ editado: true }) : fail("No encontré ese objetivo.");
  });

  server.registerTool("borrar_objetivo", {
    title: "Borrar objetivo",
    description: "Borra un objetivo. Confirmalo con el usuario antes.",
    inputSchema: { id: uuid },
    annotations: { readOnlyHint: false, destructiveHint: true },
  }, async ({ id }) => {
    const { data, error } = await sb.from("goals").delete().eq("id", id).select("id");
    if (error) return fail(`No se pudo borrar: ${error.message}`);
    return data?.length ? ok({ borrado: true }) : fail("No encontré ese objetivo.");
  });

  // ───────────── Sesiones de gimnasio ─────────────
  server.registerTool("asignar_rutina_a_sesion", {
    title: "Asignar rutina a una sesión",
    description: "Indica qué rutina fue una sesión de gimnasio ya hecha (id de ver_gimnasio). Sin rutina = que la app la reconozca sola.",
    inputSchema: { sesion_id: z.number().int(), rutina: z.string().optional().describe("Nombre o id de la rutina. Vacío = reconocer sola.") },
    annotations: { ...write, idempotentHint: true },
  }, async ({ sesion_id, rutina }) => {
    let routineId: string | null = null;
    if (rutina) {
      const r = await findRoutine(sb, rutina);
      if (!r) return fail(`No encontré la rutina "${rutina}". Hay: ${await routineNames(sb)}.`);
      routineId = r.id;
    }
    const { data, error } = await sb.from("strength_sessions").update({ routine_id: routineId }).eq("id", sesion_id).select("id");
    if (error) return fail(`No se pudo guardar: ${error.message}`);
    return data?.length ? ok({ guardado: true }) : fail("No encontré esa sesión.");
  });

  // ───────────── Eventos del calendario ─────────────
  server.registerTool("ver_eventos", {
    title: "Ver eventos del calendario",
    description: "Eventos puntuales del calendario (carrera, fútbol, días libres, etc.) entre dos fechas, con los que se repiten ya desplegados día por día. Cada uno trae su id.",
    inputSchema: { desde: isoDate.optional().describe("Por defecto, hoy."), hasta: isoDate.optional().describe("Por defecto, 30 días después de desde.") },
    annotations: { readOnlyHint: true },
  }, async ({ desde, hasta }) => {
    const from = desde ?? todayISO(), to = hasta ?? addDays(from, 30);
    const occ = occurrences(await loadEvents(sb, from, to), from, to);
    return ok(occ.map((o) => ({
      id: o.id, fecha: o.on, hora: o.time, titulo: o.title, tipo: o.kind, reemplaza_el_plan: o.replacesPlan,
      se_repite_semanal: o.repeatWeekly, hasta: o.repeatUntil, notas: o.notes,
    })));
  });

  server.registerTool("agregar_evento", {
    title: "Agregar evento al calendario",
    description: "Agrega un evento puntual (ej. una carrera, fútbol, un día libre). Puede repetirse todas las semanas. Si reemplaza el plan, ese día manda el evento en vez de la semana tipo (también cambia el objetivo de comida: descanso → objetivo de descanso). Confirmá con el usuario antes.",
    inputSchema: {
      fecha: isoDate, titulo: z.string().min(1).max(120),
      tipo: z.enum(["carrera", "deporte", "gym", "cardio", "descanso", "otro"]).describe("deporte = fútbol, pádel, etc."),
      hora: z.string().regex(/^\d{2}:\d{2}$/).optional(),
      reemplaza_el_plan: z.boolean().optional().describe("Por defecto true."),
      repetir_semanal: z.boolean().optional(), repetir_hasta: isoDate.optional(),
      rutina: z.string().optional().describe("Solo si tipo=gym: nombre o id de la rutina."),
      notas: z.string().max(500).optional(),
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
  }, async (a) => {
    const routine = a.tipo === "gym" && a.rutina ? await findRoutine(sb, a.rutina) : null;
    if (a.tipo === "gym" && a.rutina && !routine) return fail(`No encontré la rutina "${a.rutina}". Las que hay: ${await routineNames(sb)}.`);
    const { data, error } = await sb.from("calendar_events").insert({
      event_date: a.fecha, title: a.titulo, kind: a.tipo, start_time: a.hora ?? null,
      replaces_plan: a.reemplaza_el_plan ?? true, repeat_weekly: a.repetir_semanal ?? false,
      repeat_until: a.repetir_semanal ? a.repetir_hasta ?? null : null, routine_id: routine?.id ?? null, notes: a.notas ?? null,
    }).select("id").single();
    if (error) return fail(`No se pudo guardar: ${error.message}`);
    return ok({ guardado: true, id: data.id });
  });

  server.registerTool("borrar_evento", {
    title: "Borrar evento del calendario",
    description: "Borra un evento. Si se repite y mandás 'solo_fecha', saca solo ese día y deja el resto. Confirmá con el usuario antes.",
    inputSchema: { id: uuid, solo_fecha: isoDate.optional() },
    annotations: { readOnlyHint: false, destructiveHint: true },
  }, async ({ id, solo_fecha }) => {
    if (solo_fecha) {
      const { data } = await sb.from("calendar_events").select("skip_dates").eq("id", id).maybeSingle();
      if (!data) return fail("No encontré ese evento.");
      const { error } = await sb.from("calendar_events").update({ skip_dates: [...new Set([...(data.skip_dates ?? []), solo_fecha])] }).eq("id", id);
      return error ? fail(error.message) : ok({ sacado_ese_dia: solo_fecha });
    }
    const { data, error } = await sb.from("calendar_events").delete().eq("id", id).select("id");
    if (error) return fail(error.message);
    return data?.length ? ok({ borrado: true }) : fail("No encontré ese evento.");
  });
}
