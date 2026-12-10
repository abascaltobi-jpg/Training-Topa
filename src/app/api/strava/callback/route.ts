// Paso 2: Strava te devuelve acá con un "code". Lo cambiamos por la llave de acceso,
// la guardamos a tu nombre y traemos tu historial de actividades.
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { connect, syncActivities } from "@/lib/strava";

export const maxDuration = 300; // la primera importación puede traer varios años de actividades

export async function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams;
  const back = (status: string) => {
    const res = NextResponse.redirect(new URL(`/entrenamientos/cardio?strava=${status}`, request.nextUrl.origin));
    res.cookies.delete({ name: "strava_state", path: "/api/strava" });
    return res;
  };

  if (p.get("error")) return back("cancelado");
  const state = request.cookies.get("strava_state")?.value;
  if (!state || state !== p.get("state")) return back("error");
  const code = p.get("code");
  const scope = p.get("scope") ?? "";
  if (!code) return back("error");
  if (!scope.includes("activity:read")) return back("sin-permiso");

  const supabase = await createClient();
  try {
    await connect(supabase, code, scope);
  } catch (e) {
    console.error(e);
    return back("error");
  }
  const r = await syncActivities(supabase);
  return back(r.error ? "parcial" : "ok");
}
