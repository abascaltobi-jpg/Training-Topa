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
