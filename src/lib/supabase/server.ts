// Cliente de Supabase para usar en el servidor (páginas y acciones).
// Lee y escribe la "cookie" de sesión, que es como el servidor sabe que sos vos.
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./config";

export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Desde una página no se pueden escribir cookies; el proxy se encarga de renovarlas.
        }
      },
    },
  });
}
