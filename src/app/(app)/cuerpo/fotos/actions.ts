"use server";
// Subir y borrar fotos de progreso. La imagen va al bucket privado "progreso", en la carpeta de tu usuario.
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";

const POSES = ["frente", "perfil", "espalda"];
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export async function uploadPhoto(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Tu sesión se cerró. Volvé a entrar." };
  const file = fd.get("foto");
  const date = String(fd.get("taken_on") ?? "");
  const pose = String(fd.get("pose") ?? "");
  if (!(file instanceof File) || file.size === 0) return { error: "Elegí una foto." };
  if (!TYPES[file.type]) return { error: "La foto tiene que ser JPG, PNG o WebP." };
  if (file.size > 5 * 1024 * 1024) return { error: "La foto pesa más de 5 MB." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "La fecha no es válida." };
  if (!POSES.includes(pose)) return { error: "Elegí la pose." };
  const path = `${user.id}/${date}-${pose}-${crypto.randomUUID().slice(0, 8)}.${TYPES[file.type]}`;
  const up = await supabase.storage.from("progreso").upload(path, file, { contentType: file.type });
  if (up.error) { console.error(up.error); return { error: "No se pudo subir la foto. Probá de nuevo." }; }
  const notes = String(fd.get("notes") ?? "").trim().slice(0, 300) || null;
  const { error } = await supabase.from("progress_photos").insert({ taken_on: date, pose, path, notes });
  if (error) {
    console.error(error);
    await supabase.storage.from("progreso").remove([path]);
    return { error: "No se pudo guardar. Probá de nuevo." };
  }
  revalidatePath("/cuerpo/fotos");
  return { ok: true };
}

export async function deletePhoto(fd: FormData) {
  const supabase = await createClient();
  const id = String(fd.get("id") ?? "");
  const { data } = await supabase.from("progress_photos").delete().eq("id", id).select("path").maybeSingle();
  if (data?.path) await supabase.storage.from("progreso").remove([data.path]);
  revalidatePath("/cuerpo/fotos");
}
