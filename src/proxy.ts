// El "proxy" corre antes de cada página: renueva tu sesión y,
// si no iniciaste sesión, te manda a la pantalla de login.
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/supabase/config";

export async function proxy(request: NextRequest) {
  // La dirección vieja (con doble n) redirige a la nueva, que es la registrada en Strava.
  if (request.nextUrl.hostname === "trainning-topa.vercel.app") {
    const url = request.nextUrl.clone();
    url.hostname = "training-topa.vercel.app";
    return NextResponse.redirect(url, 308);
  }

  // El conector de Claude se protege solo (con su propio permiso), no con la sesión del navegador
  const path = request.nextUrl.pathname;
  if (path.startsWith("/api/mcp") || path.startsWith("/.well-known/")) return NextResponse.next();

  let response = NextResponse.next({ request });

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        toSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const loggedIn = Boolean(data?.claims);
  const isLogin = request.nextUrl.pathname.startsWith("/login");

  if (!loggedIn && !isLogin) {
    const login = new URL("/login", request.url);
    if (path !== "/") login.searchParams.set("next", path + request.nextUrl.search);
    return NextResponse.redirect(login);
  }
  if (loggedIn && isLogin) {
    const next = request.nextUrl.searchParams.get("next");
    return NextResponse.redirect(new URL(next?.startsWith("/") && !next.startsWith("//") ? next : "/", request.url));
  }
  return response;
}

export const config = {
  // Todo menos archivos estáticos (imágenes, íconos, etc.)
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
