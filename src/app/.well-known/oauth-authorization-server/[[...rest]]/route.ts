// Copia de los datos del servidor de permisos (Supabase), para clientes que los buscan en esta dirección.
import { SUPABASE_URL } from "@/lib/supabase/config";

export async function GET() {
  const r = await fetch(`${SUPABASE_URL}/.well-known/oauth-authorization-server/auth/v1`, { next: { revalidate: 3600 } });
  return new Response(await r.text(), {
    status: r.status,
    headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
  });
}
