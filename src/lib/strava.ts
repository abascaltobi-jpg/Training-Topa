// Todo lo que habla con la API de Strava. Corre SOLO en el servidor:
// el Client Secret vive en las variables de entorno de Vercel y nunca llega al navegador.
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export const STRAVA_CLIENT_ID = process.env.STRAVA_CLIENT_ID ?? "305456";
const SECRET = () => {
  const s = process.env.STRAVA_CLIENT_SECRET;
  if (!s) throw new StravaError("Falta configurar STRAVA_CLIENT_SECRET en Vercel.");
  return s;
};
// Solo lectura: perfil y actividades (incluidas las privadas). No puede publicar ni borrar nada.
export const STRAVA_SCOPE = "read,profile:read_all,activity:read_all";

export class StravaError extends Error {}

export function authorizeUrl(redirectUri: string, state: string) {
  const u = new URL("https://www.strava.com/oauth/authorize");
  u.search = new URLSearchParams({
    client_id: STRAVA_CLIENT_ID, redirect_uri: redirectUri, response_type: "code",
    approval_prompt: "auto", scope: STRAVA_SCOPE, state,
  }).toString();
  return u.toString();
}

type TokenResponse = {
  access_token: string; refresh_token: string; expires_at: number;
  athlete?: { id: number; firstname?: string; lastname?: string };
};

async function tokenRequest(params: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch("https://www.strava.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: STRAVA_CLIENT_ID, client_secret: SECRET(), ...params }),
    cache: "no-store",
  });
  if (!res.ok) throw new StravaError(`Strava rechazó la autorización (${res.status}).`);
  return res.json();
}

/** Cambia el "code" que devuelve Strava por la llave de acceso y la guarda. */
export async function connect(supabase: SupabaseClient, code: string, scope: string) {
  const t = await tokenRequest({ code, grant_type: "authorization_code" });
  const { error } = await supabase.from("strava_connections").upsert({
    athlete_id: t.athlete?.id,
    athlete_name: [t.athlete?.firstname, t.athlete?.lastname].filter(Boolean).join(" ") || null,
    access_token: t.access_token,
    refresh_token: t.refresh_token,
    expires_at: new Date(t.expires_at * 1000).toISOString(),
    scope,
    connected_at: new Date().toISOString(),
  });
  if (error) throw new StravaError("No se pudo guardar la conexión con Strava.");
}

type Connection = { access_token: string; refresh_token: string; expires_at: string; last_sync_at: string | null };

/** Devuelve una llave vigente: si está por vencer (duran 6 h), la renueva y guarda la nueva. */
async function validToken(supabase: SupabaseClient, c: Connection) {
  if (Date.parse(c.expires_at) - Date.now() > 120_000) return c.access_token;
  const t = await tokenRequest({ grant_type: "refresh_token", refresh_token: c.refresh_token });
  await supabase.from("strava_connections").update({
    access_token: t.access_token, refresh_token: t.refresh_token,
    expires_at: new Date(t.expires_at * 1000).toISOString(),
  }).not("user_id", "is", null);
  return t.access_token;
}

// Campos de una actividad que devuelve Strava (solo los que usamos)
type StravaActivity = {
  id: number; name: string; sport_type?: string; type?: string; workout_type?: number | null;
  start_date: string; start_date_local: string; distance?: number; moving_time?: number; elapsed_time?: number;
  total_elevation_gain?: number; average_speed?: number; max_speed?: number; average_heartrate?: number;
  max_heartrate?: number; average_cadence?: number; average_watts?: number; weighted_average_watts?: number;
  kilojoules?: number; suffer_score?: number; trainer?: boolean; commute?: boolean; gear_id?: string | null;
};

const toRow = (a: StravaActivity) => ({
  id: a.id,
  source: "strava",
  name: a.name,
  sport_type: a.sport_type ?? a.type ?? null,
  workout_type: a.workout_type ?? null,
  start_date: a.start_date,
  start_date_local: a.start_date_local.replace("Z", ""), // Strava manda la hora local con una "Z" de más
  distance_m: a.distance ?? null,
  moving_time_s: a.moving_time ?? null,
  elapsed_time_s: a.elapsed_time ?? null,
  elevation_gain_m: a.total_elevation_gain ?? null,
  average_speed_mps: a.average_speed ?? null,
  max_speed_mps: a.max_speed ?? null,
  average_heartrate: a.average_heartrate ?? null,
  max_heartrate: a.max_heartrate ?? null,
  average_cadence: a.average_cadence ?? null,
  average_watts: a.average_watts ?? null,
  weighted_average_watts: a.weighted_average_watts ?? null,
  kilojoules: a.kilojoules ?? null,
  suffer_score: a.suffer_score ?? null,
  trainer: a.trainer ?? null,
  commute: a.commute ?? null,
  gear_id: a.gear_id ?? null,
  raw: a,
  synced_at: new Date().toISOString(),
});

export type SyncResult = { imported: number; error?: string };

/**
 * Trae actividades de Strava y las guarda (sin duplicar).
 * La primera vez trae todo el historial; después, solo lo nuevo (con 3 días de margen
 * por si editaste algo reciente en Strava).
 */
export async function syncActivities(supabase: SupabaseClient): Promise<SyncResult> {
  const { data: c } = await supabase.from("strava_connections")
    .select("access_token, refresh_token, expires_at, last_sync_at").maybeSingle();
  if (!c) return { imported: 0, error: "Strava no está conectado." };

  try {
    const token = await validToken(supabase, c);
    const { data: last } = await supabase.from("activities").select("start_date")
      .eq("source", "strava").order("start_date", { ascending: false }).limit(1).maybeSingle();
    const after = last ? Math.floor(Date.parse(last.start_date) / 1000) - 3 * 86400 : 0;

    let imported = 0;
    for (let page = 1; page <= 40; page++) {
      const url = `https://www.strava.com/api/v3/athlete/activities?per_page=200&page=${page}&after=${after}`;
      const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
      if (res.status === 429) {
        return { imported, error: "Strava limita la cantidad de pedidos: el resto se trae en la próxima sincronización (en 15 minutos)." };
      }
      if (res.status === 401) return { imported, error: "Strava revocó el permiso. Volvé a conectar tu cuenta." };
      if (!res.ok) return { imported, error: `Strava respondió con un error (${res.status}).` };
      const list: StravaActivity[] = await res.json();
      if (list.length === 0) break;
      const { error } = await supabase.from("activities").upsert(list.map(toRow));
      if (error) return { imported, error: "No se pudieron guardar las actividades." };
      imported += list.length;
      if (list.length < 200) break;
    }
    await supabase.from("strava_connections").update({ last_sync_at: new Date().toISOString() }).not("user_id", "is", null);
    return { imported };
  } catch (e) {
    return { imported: 0, error: e instanceof StravaError ? e.message : "No se pudo conectar con Strava." };
  }
}

/** Sincroniza solo si pasaron más de `minutes` desde la última vez (para no llamar a Strava en cada visita). */
export async function syncIfStale(supabase: SupabaseClient, minutes = 30) {
  const { data: c } = await supabase.from("strava_connections").select("last_sync_at").maybeSingle();
  if (!c) return;
  if (c.last_sync_at && Date.now() - Date.parse(c.last_sync_at) < minutes * 60_000) return;
  await syncActivities(supabase);
}

/** Revoca el permiso en Strava y borra la conexión y las actividades importadas. */
export async function disconnect(supabase: SupabaseClient) {
  const { data: c } = await supabase.from("strava_connections").select("access_token").maybeSingle();
  if (c) {
    await fetch("https://www.strava.com/oauth/deauthorize", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ access_token: c.access_token }),
    }).catch(() => undefined);
  }
  await supabase.from("activities").delete().eq("source", "strava");
  await supabase.from("strava_connections").delete().not("user_id", "is", null);
}
