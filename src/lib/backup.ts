// Respaldo de toda tu información. Se excluyen solo las tablas con claves de conexión (Strava, Garmin).
import type { SupabaseClient } from "@supabase/supabase-js";

export const BACKUP_TABLES = [
  "weigh_ins", "anthropometry", "meals", "nutrition_targets", "nutrition_plan", "activities", "strength_sessions",
  "strength_sets", "garmin_daily", "routines", "routine_exercises", "week_plan", "calendar_events", "plan_overrides", "training_phases", "goals",
  "exercise_mappings", "progress_photos", "daily_checkins",
] as const;
export type BackupTable = (typeof BACKUP_TABLES)[number];

export async function readTable(sb: SupabaseClient, t: BackupTable) {
  const out: Record<string, unknown>[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from(t).select("*").range(from, from + 999);
    if (error) throw new Error(`${t}: ${error.message}`);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}

export function toCsv(rows: Record<string, unknown>[]) {
  if (!rows.length) return "";
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const cell = (v: unknown) => {
    if (v == null) return "";
    const s = typeof v === "object" ? JSON.stringify(v) : String(v);
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\n");
}
