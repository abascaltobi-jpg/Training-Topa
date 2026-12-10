// Informe semanal (lunes a domingo): entrenamiento, gimnasio, comida, cuerpo y recuperación,
// comparado con la semana anterior, con conclusiones automáticas y lo que viene.
// La misma función la usan la pantalla /informe y el entrenador de Claude.
import { dailyWeights, nutritionContext } from "./nutrition";
import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, fmt, toNum } from "./format";
import { exerciseHistory, loadGym } from "./gym";
import { acwrZone, formZone, loadActivities, loadSeries } from "./load";
import { GROUPS, muscleWeeks } from "./muscleWeek";
import { DAY_KINDS, daysBetween, loadPlan, phaseOn, routineFor, weekdayOf } from "./plan";
import { loadRecovery, type Day } from "./recovery";
import { isLegSport, isStrength, sportLabel } from "./training";

export type Note = { level: "ok" | "warn" | "bad"; text: string };
const avg = (xs: (number | null | undefined)[]) => {
  const v = xs.filter((x): x is number => typeof x === "number");
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};
const pctChange = (a: number, b: number) => (b > 0 ? (a - b) / b : null);
const WD = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

export async function weeklyReport(sb: SupabaseClient, start: string, today: string) {
  const end = addDays(start, 6), prevStart = addDays(start, -7), prevEnd = addDays(start, -1);
  const upTo = end < today ? end : today; // si la semana está en curso, hasta hoy
  const [acts, gym, plan, rec, { data: meals }, { data: weighs }, { data: isak }] = await Promise.all([
    loadActivities(sb), loadGym(sb), loadPlan(sb), loadRecovery(sb, addDays(prevStart, -35)),
    sb.from("meals").select("eaten_on, kcal, protein_g, carbs_g, fat_g").gte("eaten_on", prevStart).lte("eaten_on", end),
    sb.from("weigh_ins").select("measured_on, measured_at, created_at, weight_kg").gte("measured_on", addDays(prevStart, -7)).lte("measured_on", end).order("measured_on"),
    sb.from("anthropometry").select("measured_on, sum_6_skinfolds").lte("measured_on", end).order("measured_on", { ascending: false }).limit(1),
  ]);
  const nut = await nutritionContext(sb, today, plan.week);

  // ── Entrenamiento ──
  const series = loadSeries(acts, upTo);
  const at = (d: string) => series.find((x) => x.date === d) ?? null;
  const inWeek = (d: string, a: string, b: string) => d >= a && d <= b;
  const wActs = acts.filter((a) => inWeek(a.date, start, end));
  const wCardio = wActs.filter((a) => !isStrength(a.sport));
  const pActs = acts.filter((a) => inWeek(a.date, prevStart, prevEnd));
  const sum = (xs: typeof acts, f: (a: (typeof acts)[number]) => number) => xs.reduce((s, a) => s + f(a), 0);
  const bySport = [...new Set(wCardio.map((a) => a.sport))].map((s) => {
    const xs = wCardio.filter((a) => a.sport === s);
    return { deporte: sportLabel(s), sesiones: xs.length, horas: sum(xs, (a) => a.minutes) / 60, km: sum(xs, (a) => a.km), carga: sum(xs, (a) => a.load) };
  }).sort((a, b) => b.carga - a.carga);
  const endDay = at(upTo);
  const training = {
    sesiones: wCardio.length, horas: sum(wCardio, (a) => a.minutes) / 60, kmCorriendo: sum(wActs.filter((a) => /Run/.test(a.sport)), (a) => a.km),
    carga: sum(wActs, (a) => a.load), cargaAnterior: sum(pActs, (a) => a.load),
    kmCorriendoAnterior: sum(pActs.filter((a) => /Run/.test(a.sport)), (a) => a.km),
    acwr: endDay?.acwr ?? null, zona: acwrZone(endDay?.acwr ?? null),
    estadoFisico: endDay?.ctl ?? null, forma: endDay?.tsb ?? null, formaZona: endDay ? formZone(endDay.tsb, endDay.ctl) : null,
    porDeporte: bySport,
  };

  // ── Gimnasio ──
  const gSessions = gym.sessions.filter((s) => inWeek(s.date, start, end)).sort((a, b) => a.date.localeCompare(b.date));
  const mw = muscleWeeks(gym.sessions, gym.catalog, start, 1)[0];
  const plannedGym = Object.values(plan.week).filter((d) => d?.kind === "gym").length;
  const records: { ejercicio: string; antes: number; ahora: number; serie: string }[] = [];
  for (const name of new Set(gSessions.flatMap((s) => s.sets.map((x) => x.exercise)))) {
    if (gym.catalog.repsOnly(name)) continue;
    const h = exerciseHistory(gym.sessions, name);
    const before = Math.max(0, ...h.filter((x) => x.date < start).map((x) => x.e1rm ?? 0));
    const best = h.filter((x) => inWeek(x.date, start, end)).reduce<(typeof h)[number] | null>((a, x) => (!a || (x.e1rm ?? 0) > (a.e1rm ?? 0) ? x : a), null);
    if (best?.e1rm && before > 0 && best.e1rm > before + 0.4) {
      records.push({ ejercicio: gym.catalog.label(name), antes: before, ahora: best.e1rm, serie: `${fmt(best.topWeight, best.topWeight % 1 ? 1 : 0)} kg × ${best.topReps}` });
    }
  }
  const gymPart = {
    sesiones: gSessions.length, planificadas: plannedGym,
    rutinas: gSessions.map((s) => `${WD[weekdayOf(s.date)]}: ${routineFor(s, plan.routines)?.routine.name ?? s.name}`),
    series: gSessions.reduce((n, s) => n + s.sets.filter((x) => !x.warmup).length, 0),
    calentamiento: gSessions.reduce((n, s) => n + s.sets.filter((x) => x.warmup).length, 0),
    sinMapear: mw.unmapped,
    deportesDePierna: wActs.filter((a) => isLegSport(a.sport)).map((a) => ({ deporte: sportLabel(a.sport), minutos: Math.round(a.minutes) })),
    porGrupo: GROUPS.map((g) => ({ grupo: g.label, zona: g.zone, series: mw.groups[g.key].sets })),
    records: records.sort((a, b) => b.ahora / b.antes - a.ahora / a.antes),
  };

  // ── Comida ──
  const dayTot = (from: string, to: string) => {
    const m = new Map<string, { kcal: number; f: number; c: number; p: number }>();
    for (const r of (meals ?? []).filter((r) => inWeek(r.eaten_on, from, to))) {
      const d = m.get(r.eaten_on) ?? { kcal: 0, f: 0, c: 0, p: 0 };
      d.kcal += toNum(r.kcal) ?? 0; d.f += toNum(r.fat_g) ?? 0; d.c += toNum(r.carbs_g) ?? 0; d.p += toNum(r.protein_g) ?? 0;
      m.set(r.eaten_on, d);
    }
    return m;
  };
  const wDays = dayTot(start, end), pDays = dayTot(prevStart, prevEnd);
  const tgt = (d: string) => nut.forDate(d);
  const logged = [...wDays.entries()];
  const protOk = logged.filter(([d, v]) => v.p >= tgt(d).p * 0.9).length;
  const kcalOk = logged.filter(([d, v]) => Math.abs(v.kcal - tgt(d).kcal) <= tgt(d).kcal * 0.1).length;
  const food = {
    diasCargados: logged.length, diasSemana: daysBetween(start, upTo) + 1,
    kcal: avg(logged.map(([, v]) => v.kcal)), grasas: avg(logged.map(([, v]) => v.f)), carbos: avg(logged.map(([, v]) => v.c)), proteinas: avg(logged.map(([, v]) => v.p)),
    objetivo: {
      kcal: avg(logged.map(([d]) => tgt(d).kcal)), grasas: avg(logged.map(([d]) => tgt(d).f)),
      carbos: avg(logged.map(([d]) => tgt(d).c)), proteinas: avg(logged.map(([d]) => tgt(d).p)),
      diasEntreno: logged.filter(([d]) => tgt(d).kind === "entreno").length, diasDescanso: logged.filter(([d]) => tgt(d).kind === "descanso").length,
    },
    diasProteinaOk: protOk, diasKcalEnRango: kcalOk,
    kcalAnterior: avg([...pDays.values()].map((v) => v.kcal)), proteinasAnterior: avg([...pDays.values()].map((v) => v.p)),
  };

  // ── Cuerpo ──
  // Un pesaje por día (el primero de la mañana). El % de grasa de la balanza no se usa: la composición sale del ISAK.
  const w = dailyWeights(weighs ?? []).map((r) => ({ date: r.measured_on as string, kg: toNum(r.weight_kg)! }));
  const wWeek = w.filter((x) => inWeek(x.date, start, end)), wPrev = w.filter((x) => inWeek(x.date, prevStart, prevEnd));
  const body = {
    pesajes: wWeek.length, promedio: avg(wWeek.map((x) => x.kg)), promedioAnterior: avg(wPrev.map((x) => x.kg)),
    isak: isak?.[0] ? { fecha: isak[0].measured_on as string, sumaPliegues: toNum(isak[0].sum_6_skinfolds) } : null,
  };

  // ── Recuperación ──
  const r = (from: string, to: string, k: keyof Day) => avg(rec.filter((d) => inWeek(d.date, from, to)).map((d) => d[k] as number | null));
  const sleepH = (a: number | null) => (a == null ? null : a / 3600);
  const recovery = {
    noches: rec.filter((d) => inWeek(d.date, start, end)).length,
    sueno: sleepH(r(start, end, "sleepS")), suenoAnterior: sleepH(r(prevStart, prevEnd, "sleepS")),
    puntajeSueno: r(start, end, "sleepScore"), hrv: r(start, end, "hrv"), hrvAnterior: r(prevStart, prevEnd, "hrv"),
    fcReposo: r(start, end, "rhr"), fcReposoAnterior: r(prevStart, prevEnd, "rhr"),
    bodyBattery: r(start, end, "bbHigh"), estres: r(start, end, "stress"),
    nochesCortas: rec.filter((d) => inWeek(d.date, start, end) && d.sleepS != null && d.sleepS < 6 * 3600).length,
  };

  // ── Conclusiones ──
  const notes: Note[] = [];
  const phase = phaseOn(plan.phases, start);
  const easyPhase = phase?.kind === "taper" || phase?.kind === "descarga";
  if (training.zona) {
    notes.push(easyPhase && training.zona.key === "bajo"
      ? { level: "ok", text: `Carga: ACWR ${fmt(training.acwr, 2)}, más baja que tu costumbre, como corresponde a una semana de ${phase!.kind === "taper" ? "taper" : "descarga"}.` }
      : { level: training.zona.level, text: `Carga: ACWR ${fmt(training.acwr, 2)} (${training.zona.label.toLowerCase()}). ${training.zona.text}` });
  }
  const dl = pctChange(training.carga, training.cargaAnterior);
  if (dl != null && Math.abs(dl) >= 0.3) notes.push({ level: dl > 0.5 ? "warn" : "ok", text: `La carga ${dl > 0 ? "subió" : "bajó"} ${fmt(Math.abs(dl) * 100, 0)} % contra la semana anterior.` });
  if (training.kmCorriendoAnterior > 0 && training.kmCorriendo > training.kmCorriendoAnterior * 1.1 + 2) {
    notes.push({ level: "warn", text: `Corriste ${fmt(training.kmCorriendo)} km, ${fmt((training.kmCorriendo / training.kmCorriendoAnterior - 1) * 100, 0)} % más que la semana anterior: la regla general es no subir más de 10 % por semana.` });
  }
  if (plannedGym) {
    notes.push(gymPart.sesiones >= plannedGym
      ? { level: "ok", text: `Gimnasio: ${gymPart.sesiones} de ${plannedGym} sesiones planificadas. ¡Completo!` }
      : { level: "warn", text: `Gimnasio: ${gymPart.sesiones} de ${plannedGym} sesiones planificadas.` });
  }
  const low = gymPart.porGrupo.filter((g) => g.zona !== "pierna" && g.series < 10);
  if (gymPart.sesiones && low.length) notes.push({ level: "warn", text: `Por debajo de 10 series: ${low.map((g) => `${g.grupo.toLowerCase()} (${fmt(g.series, g.series % 1 ? 1 : 0)})`).join(", ")}.` });
  const legs = gymPart.porGrupo.filter((g) => g.grupo === "Cuádriceps" || g.grupo === "Isquios").reduce((s, g) => s + g.series, 0);
  if (legs === 0) {
    const ls = gymPart.deportesDePierna;
    notes.push(ls.length
      ? { level: "ok", text: `Pierna: sin series de gym, pero ${ls.map((x) => `${x.deporte.toLowerCase()} ${x.minutos} min`).join(", ")} cuenta como estímulo de pierna.` }
      : { level: "bad", text: "Pierna en 0 series esta semana." });
  }
  if (gymPart.sinMapear > 0) notes.push({ level: "warn", text: `${fmt(gymPart.sinMapear, 0)} series de ejercicios sin mapear no se contaron por músculo: completalos en Ajustes.` });
  if (gymPart.records.length) notes.push({ level: "ok", text: `Récords de fuerza: ${gymPart.records.map((x) => x.ejercicio).join(", ")}.` });
  if (food.diasCargados === 0) notes.push({ level: "warn", text: "No hay comidas cargadas esta semana: sin eso no se puede evaluar la dieta." });
  else {
    if (food.diasCargados < food.diasSemana) notes.push({ level: "warn", text: `Comidas cargadas ${food.diasCargados} de ${food.diasSemana} días: los promedios pueden engañar.` });
    notes.push({ level: protOk >= food.diasCargados * 0.8 ? "ok" : "warn", text: `Proteína en objetivo (90 % o más) ${protOk} de ${food.diasCargados} días.` });
  }
  if (body.promedio != null && body.promedioAnterior != null) {
    const d = body.promedio - body.promedioAnterior;
    notes.push({ level: d <= -0.1 ? "ok" : d > 0.2 ? "warn" : "ok", text: `Peso promedio ${fmt(body.promedio)} kg (${d > 0 ? "+" : "−"}${fmt(Math.abs(d))} kg vs la semana anterior)${d <= -0.1 && body.promedio ? `: ${fmt((-d / body.promedioAnterior) * 100, 1)} % del peso, ${-d / body.promedioAnterior > 0.01 ? "un ritmo rápido: cuidá no perder músculo" : "buen ritmo para definir"}` : d > 0.2 ? ": en definición conviene revisar las calorías" : ""}.` });
  } else if (body.pesajes < 2) {
    notes.push({ level: "warn", text: `${body.pesajes === 0 ? "Ningún pesaje" : "Un solo pesaje"} esta semana: con 3 o más la tendencia es mucho más confiable.` });
  }
  if (recovery.sueno != null) notes.push({ level: recovery.sueno >= 7 ? "ok" : recovery.sueno >= 6.3 ? "warn" : "bad", text: `Sueño promedio ${fmt(recovery.sueno)} h${recovery.nochesCortas ? ` (${recovery.nochesCortas} noche${recovery.nochesCortas > 1 ? "s" : ""} de menos de 6 h)` : ""}.` });
  if (recovery.hrv != null && recovery.hrvAnterior != null) {
    if (recovery.hrv < recovery.hrvAnterior * 0.92) notes.push({ level: "warn", text: `La HRV bajó de ${fmt(recovery.hrvAnterior, 0)} a ${fmt(recovery.hrv, 0)} ms: señal de cansancio acumulado.` });
    else if (recovery.hrv > recovery.hrvAnterior * 1.08) notes.push({ level: "ok", text: `La HRV subió de ${fmt(recovery.hrvAnterior, 0)} a ${fmt(recovery.hrv, 0)} ms: el cuerpo está asimilando bien.` });
  }

  // ── Lo que viene ──
  const nextStart = addDays(start, 7);
  const nextPhase = phaseOn(plan.phases, nextStart);
  const nextWeek = [1, 2, 3, 4, 5, 6, 0].map((wd) => {
    const d = plan.week[wd];
    return { dia: WD[wd], que: d ? plan.routines.find((x) => x.id === d.routineId)?.name ?? (d.label || DAY_KINDS[d.kind]) : "—" };
  });
  const goals = plan.goals.filter((g) => !g.done && g.due && g.due >= nextStart && g.due <= addDays(nextStart, 27))
    .map((g) => ({ objetivo: g.title, fecha: g.due!, faltan: daysBetween(today, g.due!) }));

  return {
    semana: { desde: start, hasta: end, enCurso: end >= today },
    fase: phase?.name ?? null,
    entrenamiento: training, gimnasio: gymPart, comida: food, cuerpo: body, recuperacion: recovery,
    conclusiones: notes,
    proxima: { fase: nextPhase?.name ?? null, semanaTipo: nextWeek, objetivos: goals },
  };
}
export type WeeklyReport = Awaited<ReturnType<typeof weeklyReport>>;
