"use server";
// Mapear a mano los ejercicios que llegan de Garmin con un nombre desconocido.
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { MUSCLE_ES } from "@/lib/gym";
import type { ActionResult } from "@/lib/types";

export async function saveMapping(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const source = String(fd.get("source_name") ?? "").trim();
  const catalog = String(fd.get("catalog_name") ?? "").trim();
  const nameEs = String(fd.get("name_es") ?? "").trim().slice(0, 80);
  const main = String(fd.get("main") ?? "");
  const extra = fd.getAll("extra").map(String).filter((m) => m in MUSCLE_ES && m !== main);
  if (!source) return { error: "Falta el ejercicio." };
  let row;
  if (catalog) row = { source_name: source, catalog_name: catalog, name_es: null, muscle_groups: null };
  else {
    if (!(main in MUSCLE_ES)) return { error: "Elegí un ejercicio del catálogo o el músculo principal." };
    row = { source_name: source, catalog_name: null, name_es: nameEs || null, muscle_groups: [main, ...extra] };
  }
  const { error } = await supabase.from("exercise_mappings").upsert(row, { onConflict: "user_id,source_name" });
  if (error) { console.error(error); return { error: "No se pudo guardar. Probá de nuevo." }; }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteMapping(fd: FormData) {
  const supabase = await createClient();
  await supabase.from("exercise_mappings").delete().eq("source_name", String(fd.get("id") ?? ""));
  revalidatePath("/", "layout");
}
