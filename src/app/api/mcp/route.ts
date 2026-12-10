// Conector para Claude (protocolo MCP). Claude se conecta acá con un permiso (token)
// que le diste al aprobar la conexión con tu usuario. Sin ese permiso no se ve nada.
import { createClient } from "@supabase/supabase-js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/supabase/config";
import { registerTools } from "@/lib/mcp/tools";
import { registerEditTools } from "@/lib/mcp/editTools";

export const maxDuration = 60;

const INSTRUCTIONS = `Sos el entrenador personal del usuario en su app "Training Topa": entrenamiento (Strava y gimnasio de Garmin), recuperación (Garmin), alimentación y composición corporal.
Hablá en castellano rioplatense, claro y sin tecnicismos innecesarios.
Al arrancar una charla, usá resumen_de_hoy. Para análisis, leé los datos antes de opinar y citá los números.
Antes de cargar, corregir o borrar algo (comidas, pesajes, rutinas, ejercicios, fases u objetivos), mostrá exactamente qué vas a guardar. Para editar el plan, primero mirá ver_plan para tener los ids. Si estimás calorías o macros, decilo.
Para preguntas de carga, fatiga o riesgo de lesión usá ver_carga; para el repaso de la semana, ver_informe_semanal.
Macros siempre en orden: grasas, carbos, proteínas.
Las fechas son de Argentina (AAAA-MM-DD).`;

function unauthorized(req: Request, error = "invalid_token") {
  const origin = new URL(req.url).origin;
  return new Response(JSON.stringify({ error, error_description: "Falta autorización: conectá Training Topa desde Claude." }), {
    status: 401,
    headers: {
      "Content-Type": "application/json",
      "WWW-Authenticate": `Bearer error="${error}", resource_metadata="${origin}/.well-known/oauth-protected-resource/api/mcp"`,
    },
  });
}

async function handle(req: Request) {
  const token = req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return unauthorized(req);

  // Cliente de Supabase que actúa como vos (con tu token): las reglas RLS siguen protegiendo los datos
  const sb = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  let sub: string | undefined, clientId = "";
  try {
    const { data, error } = await sb.auth.getClaims(token);
    if (!error) { sub = data?.claims?.sub; clientId = String(data?.claims?.client_id ?? ""); }
  } catch { /* token mal formado */ }
  if (!sub) return unauthorized(req);

  const server = new McpServer({ name: "training-topa", version: "1.0.0" }, { instructions: INSTRUCTIONS });
  registerTools(server, sb);
  registerEditTools(server, sb);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  return transport.handleRequest(req, { authInfo: { token, clientId, scopes: [] } });
}

export const POST = handle;
export const GET = handle;
export const DELETE = handle;
