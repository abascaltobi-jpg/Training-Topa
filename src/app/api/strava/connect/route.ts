// Paso 1 de la conexión: te manda a Strava a dar permiso.
// El "state" es un código al azar que guardamos en una cookie y Strava nos devuelve:
// así comprobamos que la vuelta la iniciaste vos y no un tercero.
import { NextResponse, type NextRequest } from "next/server";
import { authorizeUrl } from "@/lib/strava";

export async function GET(request: NextRequest) {
  const state = crypto.randomUUID();
  const redirectUri = new URL("/api/strava/callback", request.nextUrl.origin).toString();
  const res = NextResponse.redirect(authorizeUrl(redirectUri, state));
  res.cookies.set("strava_state", state, {
    httpOnly: true, secure: request.nextUrl.protocol === "https:", sameSite: "lax", maxAge: 600, path: "/api/strava",
  });
  return res;
}
