// Cálculos del perfil antropométrico ISAK (los mismos que trae el informe ISAKMetry).
// Todo se calcula a partir de las medidas cargadas: así no hay que copiar índices a mano.

export type Study = {
  weight_kg: number | null; height_cm: number | null;
  sf_triceps: number | null; sf_subscapular: number | null; sf_supraspinale: number | null;
  sf_abdominal: number | null; sf_thigh: number | null; sf_calf: number | null;
  g_arm_relaxed: number | null; g_arm_flexed: number | null; g_waist: number | null;
  g_hip: number | null; g_thigh: number | null; g_calf: number | null;
  fat_mass_kg: number | null; fat_free_mass_kg: number | null;
  adipose_tissue_kg: number | null; muscle_tissue_kg: number | null;
};

const ok = (...v: (number | null)[]) => v.every((x) => x !== null && Number.isFinite(x));
const div = (a: number | null, b: number | null) => (ok(a, b) && b !== 0 ? a! / b! : null);
const pct = (a: number | null, b: number | null) => { const d = div(a, b); return d === null ? null : d * 100; };
/** Perímetro corregido = perímetro − π × pliegue (pliegue en cm). */
const corrected = (girth: number | null, skinfoldMm: number | null) =>
  ok(girth, skinfoldMm) ? girth! - Math.PI * (skinfoldMm! / 10) : null;

export function derive(s: Study) {
  const hM = s.height_cm !== null ? s.height_cm / 100 : null;
  const sum6 = ok(s.sf_triceps, s.sf_subscapular, s.sf_supraspinale, s.sf_abdominal, s.sf_thigh, s.sf_calf)
    ? s.sf_triceps! + s.sf_subscapular! + s.sf_supraspinale! + s.sf_abdominal! + s.sf_thigh! + s.sf_calf! : null;
  const adiposePct = pct(s.adipose_tissue_kg, s.weight_kg);
  const musclePct = pct(s.muscle_tissue_kg, s.weight_kg);
  return {
    sum6,
    fatPct: pct(s.fat_mass_kg, s.weight_kg),
    fatFreePct: pct(s.fat_free_mass_kg, s.weight_kg),
    adiposePct,
    musclePct,
    otherTissuePct: adiposePct !== null && musclePct !== null ? 100 - adiposePct - musclePct : null,
    /** Índice adiposo muscular: kg de tejido adiposo que carga cada kg de músculo (menor = mejor). */
    adiposeMuscleIndex: div(s.adipose_tissue_kg, s.muscle_tissue_kg),
    armCorrected: corrected(s.g_arm_relaxed, s.sf_triceps),
    thighCorrected: corrected(s.g_thigh, s.sf_thigh),
    calfCorrected: corrected(s.g_calf, s.sf_calf),
    armFlexedMinusRelaxed: ok(s.g_arm_flexed, s.g_arm_relaxed) ? s.g_arm_flexed! - s.g_arm_relaxed! : null,
    bmi: ok(s.weight_kg, hM) ? s.weight_kg! / (hM! * hM!) : null,
    waistHip: div(s.g_waist, s.g_hip),
    waistHeight: div(s.g_waist, s.height_cm),
    /** Índice de conicidad = cintura (m) / (0,109 × √(peso / talla (m))) */
    conicity: ok(s.g_waist, s.weight_kg, hM) ? (s.g_waist! / 100) / (0.109 * Math.sqrt(s.weight_kg! / hM!)) : null,
    /** Índice de distribución de grasa = pliegues de extremidades / pliegues de tronco */
    fatDistribution: ok(s.sf_triceps, s.sf_thigh, s.sf_calf, s.sf_subscapular, s.sf_supraspinale, s.sf_abdominal)
      ? (s.sf_triceps! + s.sf_thigh! + s.sf_calf!) / (s.sf_subscapular! + s.sf_supraspinale! + s.sf_abdominal!) : null,
  };
}
export type Derived = ReturnType<typeof derive>;

const n = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
/** Pasa una fila de la base (números que pueden venir como texto) al tipo Study. */
export function toStudy(r: Record<string, unknown>): Study {
  const keys: (keyof Study)[] = ["weight_kg", "height_cm", "sf_triceps", "sf_subscapular", "sf_supraspinale", "sf_abdominal", "sf_thigh", "sf_calf",
    "g_arm_relaxed", "g_arm_flexed", "g_waist", "g_hip", "g_thigh", "g_calf", "fat_mass_kg", "fat_free_mass_kg", "adipose_tissue_kg", "muscle_tissue_kg"];
  return Object.fromEntries(keys.map((k) => [k, n(r[k])])) as Study;
}

/**
 * Cintura sospechosa: cambia 3 cm o más entre estudios, el peso casi no se movió (< 3 kg)
 * y los pliegues no acompañan (la cintura sube pero la suma de pliegues no sube, o al revés).
 * En ese caso no se muestra como progreso ni como alerta: "revisar medición".
 */
export function waistSuspect(cur: Study, prev: Study | null | undefined): boolean {
  if (!prev || !ok(cur.g_waist, prev.g_waist)) return false;
  const dw = cur.g_waist! - prev.g_waist!;
  if (Math.abs(dw) < 3) return false;
  const dKg = ok(cur.weight_kg, prev.weight_kg) ? Math.abs(cur.weight_kg! - prev.weight_kg!) : 0;
  const a = derive(cur).sum6, b = derive(prev).sum6;
  const dSum = a !== null && b !== null ? a - b : 0;
  return dKg < 3 && (dw > 0 ? dSum <= 1 : dSum >= -1);
}

const r1 = (v: number | null) => (v === null ? null : Math.round(v * 10) / 10);
/** Resumen calculado de un estudio para el conector de Claude (con Δ contra el anterior). */
export function isakDerived(row: Record<string, unknown>, prevRow?: Record<string, unknown>) {
  const s = toStudy(row), p = prevRow ? toStudy(prevRow) : null;
  const d = derive(s), dp = p ? derive(p) : null;
  const delta = (a: number | null, b: number | null | undefined) => (a !== null && b !== null && b !== undefined ? r1(a - b) : null);
  const suspect = waistSuspect(s, p);
  return {
    suma_6_pliegues_mm: r1(d.sum6),
    masa_grasa: { kg: r1(s.fat_mass_kg), pct: r1(d.fatPct) },
    tejido_adiposo_kerr: { kg: r1(s.adipose_tissue_kg), pct: r1(d.adiposePct) },
    masa_muscular: { kg: r1(s.muscle_tissue_kg), pct: r1(d.musclePct) },
    cintura: suspect ? "revisar medición (no coincide con los pliegues: no usar como progreso)" : r1(s.g_waist),
    vs_estudio_anterior: p ? {
      peso_kg: delta(s.weight_kg, p.weight_kg), suma_6_pliegues_mm: delta(d.sum6, dp!.sum6),
      masa_grasa_kg: delta(s.fat_mass_kg, p.fat_mass_kg), masa_muscular_kg: delta(s.muscle_tissue_kg, p.muscle_tissue_kg),
      cintura_cm: suspect ? "revisar medición" : delta(s.g_waist, p.g_waist),
    } : null,
  };
}
