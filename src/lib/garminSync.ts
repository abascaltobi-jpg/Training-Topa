// Actualizar Garmin a pedido: Garmin no tiene una conexión oficial como Strava, así que los datos
// los baja el proceso "Sincronizar Garmin" de GitHub Actions. Desde la app le pedimos a GitHub que lo corra ya.
// Necesita la variable GITHUB_DISPATCH_TOKEN en Vercel: un token de GitHub con permiso "Actions: read and write"
// solo sobre este repositorio.
import type { SupabaseClient } from "@supabase/supabase-js";

const REPO = "abascaltobi-jpg/Training-Topa";
const WORKFLOW = "garmin-sync.yml";
const API = `https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}`;

export type GarminRun = { status: "queued" | "in_progress" | "completed" | string; ok: boolean | null; startedAt: string; url: string } | null;

function headers(token: string) {
  return { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "training-topa" };
}

export function garminSyncConfigured() {
  return !!process.env.GITHUB_DISPATCH_TOKEN;
}

/** Última corrida del proceso (programada o a pedido). */
export async function lastGarminRun(): Promise<GarminRun> {
  const token = process.env.GITHUB_DISPATCH_TOKEN;
  if (!token) return null;
  const r = await fetch(`${API}/runs?per_page=1`, { headers: headers(token), cache: "no-store" });
  if (!r.ok) return null;
  const run = (await r.json()).workflow_runs?.[0];
  if (!run) return null;
  return { status: run.status, ok: run.status === "completed" ? run.conclusion === "success" : null, startedAt: run.run_started_at ?? run.created_at, url: run.html_url };
}

/** Pide una corrida ya. Si hay una en curso, no pide otra. */
export async function dispatchGarmin(): Promise<{ error?: string; message?: string }> {
  const token = process.env.GITHUB_DISPATCH_TOKEN;
  if (!token) return { error: "Falta configurar el permiso para actualizar Garmin desde la app (GITHUB_DISPATCH_TOKEN en Vercel)." };
  const last = await lastGarminRun();
  if (last && last.status !== "completed") return { message: "Ya se está actualizando: en un par de minutos aparecen los datos." };
  const r = await fetch(`${API}/dispatches`, {
    method: "POST", headers: { ...headers(token), "Content-Type": "application/json" },
    body: JSON.stringify({ ref: "main", inputs: { backfill_days: "3" } }),
  });
  if (r.status === 204) return { message: "Pedido enviado. Garmin tarda 2 o 3 minutos en actualizarse." };
  if (r.status === 401 || r.status === 403) return { error: "GitHub rechazó el permiso: revisá que el token siga vigente y tenga acceso a Actions." };
  return { error: `No se pudo pedir la actualización (GitHub respondió ${r.status}).` };
}

/** Última vez que entraron datos de Garmin a la base. */
export async function lastGarminData(sb: SupabaseClient): Promise<string | null> {
  const { data } = await sb.from("garmin_daily").select("synced_at").order("synced_at", { ascending: false }).limit(1);
  return (data?.[0]?.synced_at as string | undefined) ?? null;
}
