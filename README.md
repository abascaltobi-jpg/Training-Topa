# Training Topa

App web para seguir entrenamientos, alimentación y evolución física.

**Tecnología:** Next.js + TypeScript + Tailwind CSS, publicada en Vercel.

## Etapas
1. ✅ Base: panel principal y menú
2. ✅ Carga manual: pesajes, antropometría y comidas, con gráficos (incluye login)
3. ✅ Conexión con Strava
4. ✅ Conexión con Garmin: recuperación (sueño, HRV, FC en reposo, Body Battery) y gimnasio (series, músculos, récords)
5. ✅ Rutinas, calendario y objetivos (fases, sugerencia de peso, plan contra lo hecho)
6. ✅ Análisis de alto rendimiento: carga (ACWR, estado físico, fatiga y forma) e informe semanal imprimible
7. Usuario y contraseña, seguridad y uso desde el celular

## Conectar con Claude (entrenador)

La app tiene un conector (protocolo MCP) en `https://training-topa.vercel.app/api/mcp`.
Claude pide permiso con el login de Supabase (OAuth 2.1): la primera vez abre la pantalla
`/oauth/consent`, entrás con tu cuenta y tocás "Permitir". Después Claude puede leer tus datos
y cargar o editar comidas, pesajes, rutinas, semana tipo, fases y objetivos, siempre con tus permisos (RLS).

Para agregarlo: en Claude, Configuración → Conectores → Agregar conector personalizado,
y pegar la dirección de arriba.
