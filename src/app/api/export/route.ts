// Descarga de respaldo: /api/export (todo en JSON) o /api/export?tabla=meals&formato=csv
import { createClient } from "@/lib/supabase/server";
import { BACKUP_TABLES, readTable, toCsv, type BackupTable } from "@/lib/backup";
import { todayISO } from "@/lib/format";

export async function GET(req: Request) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return new Response("Tenés que iniciar sesión.", { status: 401 });
  const url = new URL(req.url);
  const tabla = url.searchParams.get("tabla");
  const day = todayISO();
  try {
    if (tabla) {
      if (!BACKUP_TABLES.includes(tabla as BackupTable)) return new Response("Tabla desconocida.", { status: 400 });
      const rows = await readTable(supabase, tabla as BackupTable);
      return new Response("﻿" + toCsv(rows), {
        headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="training-topa-${tabla}-${day}.csv"` },
      });
    }
    const all: Record<string, unknown> = { exportado: new Date().toISOString(), version: 1 };
    for (const t of BACKUP_TABLES) all[t] = await readTable(supabase, t);
    return new Response(JSON.stringify(all), {
      headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="training-topa-respaldo-${day}.json"` },
    });
  } catch (e) {
    console.error(e);
    return new Response("No se pudo armar el respaldo. Probá de nuevo.", { status: 500 });
  }
}
