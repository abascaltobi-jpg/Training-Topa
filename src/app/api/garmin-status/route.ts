// Estado de la actualización de Garmin, para que el botón sepa cuándo terminó.
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { lastGarminData, lastGarminRun } from "@/lib/garminSync";

export async function GET() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const [run, lastData] = await Promise.all([lastGarminRun(), lastGarminData(supabase)]);
  return NextResponse.json({ run, lastData }, { headers: { "Cache-Control": "no-store" } });
}
