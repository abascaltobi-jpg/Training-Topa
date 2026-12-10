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

## Definiciones
- **Gimnasio:** desde el 11/12/2026 el detalle de fuerza sale de Garmin (Strava queda para cardio y carga). Los ejercicios con nombre desconocido quedan "sin mapear" y se completan en Ajustes.
- **Calentamiento:** series con menos del 60 % del peso de la serie más pesada de ese ejercicio ese día; no cuentan para el volumen.
- **1RM (Epley):** con series de hasta 12 repeticiones; por encima se marca "aprox".
- **Objetivo de comida por tipo de día** (según la semana tipo): entreno 1850 kcal, descanso 1650 kcal. Proteína 1,9 g/kg del peso actual, grasa 55 g (piso 0,8 g/kg), los carbos completan.
- **Día de comida:** lo comido hasta las 4:00 cuenta para el día anterior. Las comidas estimadas se marcan con "~".
- **Pesaje del día:** el primero de la mañana; un valor por día alimenta el promedio de 7 días.
- **Composición corporal:** sale del ISAK (suma de 6 pliegues como métrica principal). El % de grasa/músculo/visceral de la balanza se muestra en gris como estimación ruidosa. La proyección se ancla al último ISAK.
- **Carga:** aguda 7 días vs crónica 28 días (ACWR), con aviso si pasa de 1,3. Fútbol y deportes similares cuentan como pierna y cardio.
- **Balance energético:** lo comido contra el gasto total de Garmin.
- **Respaldo:** toda la base en JSON o CSV desde Ajustes.

## Conectar con Claude (entrenador)

La app tiene un conector (protocolo MCP) en `https://training-topa.vercel.app/api/mcp`.
Claude pide permiso con el login de Supabase (OAuth 2.1): la primera vez abre la pantalla
`/oauth/consent`, entrás con tu cuenta y tocás "Permitir". Después Claude puede leer tus datos
y cargar o editar comidas, pesajes, rutinas, semana tipo, fases y objetivos, siempre con tus permisos (RLS).

Para agregarlo: en Claude, Configuración → Conectores → Agregar conector personalizado,
y pegar la dirección de arriba.
