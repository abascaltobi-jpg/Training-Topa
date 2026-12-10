// Le dice a Claude quién da los permisos para usar el conector: el login de Supabase.
import { SUPABASE_URL } from "@/lib/supabase/config";

export function GET(req: Request) {
  const origin = new URL(req.url).origin;
  return Response.json({
    resource: `${origin}/api/mcp`,
    authorization_servers: [`${SUPABASE_URL}/auth/v1`],
    bearer_methods_supported: ["header"],
    resource_name: "Training Topa",
  }, { headers: { "Access-Control-Allow-Origin": "*" } });
}
