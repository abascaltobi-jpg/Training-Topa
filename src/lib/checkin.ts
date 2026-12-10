// Check-in subjetivo: cuatro preguntas de 1 a 5. Para hambre, más alto es peor.
export const CHECKIN_FIELDS = [
  { key: "energy", label: "Energía", low: "agotado", high: "a full", higherIsBetter: true },
  { key: "mood", label: "Ánimo", low: "bajo", high: "excelente", higherIsBetter: true },
  { key: "hunger", label: "Hambre", low: "nada", high: "mucha", higherIsBetter: false },
  { key: "rpe", label: "Esfuerzo del entreno (RPE)", low: "muy suave", high: "al máximo", higherIsBetter: null },
] as const;
export type CheckinKey = (typeof CHECKIN_FIELDS)[number]["key"];
export type Checkin = { day: string; rpe: number | null; hunger: number | null; mood: number | null; energy: number | null; notes: string | null };
export const CHECKIN_COLS = "day, rpe, hunger, mood, energy, notes";
