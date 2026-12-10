// Entrenamientos: actividades importadas de Strava, volumen semanal y registro.
import { after } from "next/server";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { addDays, fmt, fmtDelta, shortDate, todayISO, toNum } from "@/lib/format";
import { syncIfStale } from "@/lib/strava";
import { fmtDuration, fmtPace, isRide, isRun, runKind, sportLabel, weekStart } from "@/lib/training";
import { DisconnectButton, SyncButton } from "@/components/StravaControls";
import { ENTRENAMIENTOS_TABS, Tabs } from "@/components/Tabs";
import { TrendChart } from "@/components/TrendChart";
import Link from "next/link";
import { Card, PageHeader, Stat } from "@/components/ui";

export const metadata: Metadata = { title: "Entrenamientos" };
export const maxDuration = 60;

const STATUS: Record<string, { ok: boolean; text: string }> = {
  ok: { ok: true, text: "¡Strava conectado! Ya importamos tus actividades." },
  parcial: { ok: true, text: "Strava conectado. Una parte de tu historial se va a terminar de traer en la próxima sincronización." },
  cancelado: { ok: false, text: "Cancelaste la conexión en Strava. Podés intentar de nuevo cuando quieras." },
  "sin-permiso": { ok: false, text: "Para importar tus entrenamientos tenés que dejar marcado el permiso de ver tus actividades. Probá de nuevo." },
  error: { ok: false, text: "No se pudo completar la conexión con Strava. Probá de nuevo." },
};

type Act = {
  id: number; name: string; sport: string | null; workout: number | null; date: string; time: string;
  dist: number; moving: number; elev: number; speed: number | null; hr: number | null; effort: number | null;
};

export default async function EntrenamientosPage(props: PageProps<"/entrenamientos">) {
  const sp = await props.searchParams;
  const supabase = await createClient();
  const today = todayISO();

  // Sincronización automática: si pasó más de 30 minutos desde la última, trae lo nuevo al entrar.
  after(() => syncIfStale(supabase)); // en segundo plano: no frena la pantalla
  const { data: conn } = await supabase.from("strava_connections").select("athlete_name, athlete_id, last_sync_at").maybeSingle();

  const from = addDays(weekStart(today), -7 * 11); // 12 semanas
  const { data } = await supabase.from("activities")
    .select("id, name, sport_type, workout_type, start_date_local, distance_m, moving_time_s, elevation_gain_m, average_speed_mps, average_heartrate, suffer_score")
    .gte("start_date_local", from).order("start_date_local", { ascending: false });

  // Sesiones de gimnasio con detalle de series (vienen de Garmin, unidas a la actividad de Strava)
  const { data: gym } = await supabase.from("strength_sessions").select("id, strava_activity_id").not("strava_activity_id", "is", null);
  const gymByStrava = new Map((gym ?? []).map((g) => [Number(g.strava_activity_id), g.id]));

  const acts: Act[] = (data ?? []).map((a) => ({
    id: a.id, name: a.name, sport: a.sport_type, workout: a.workout_type,
    date: String(a.start_date_local).slice(0, 10), time: String(a.start_date_local).slice(11, 16),
    dist: toNum(a.distance_m) ?? 0, moving: a.moving_time_s ?? 0, elev: toNum(a.elevation_gain_m) ?? 0,
    speed: toNum(a.average_speed_mps), hr: toNum(a.average_heartrate), effort: toNum(a.suffer_score),
  }));

  // Totales por semana (lunes a domingo), incluidas las semanas sin actividad
  const weeks = Array.from({ length: 12 }, (_, i) => addDays(from, 7 * i));
  const byWeek = weeks.map((w) => {
    const list = acts.filter((a) => weekStart(a.date) === w);
    return {
      week: w,
      runKm: list.filter((a) => isRun(a.sport)).reduce((s, a) => s + a.dist, 0) / 1000,
      hours: list.reduce((s, a) => s + a.moving, 0) / 3600,
      sessions: list.length,
      elev: list.reduce((s, a) => s + a.elev, 0),
    };
  });
  const thisWeek = byWeek.at(-1)!;
  const prev4 = byWeek.slice(-5, -1);
  const avg = (k: "runKm" | "hours" | "sessions" | "elev") => prev4.reduce((s, w) => s + w[k], 0) / prev4.length;
  const vsAvg = (k: "runKm" | "hours" | "sessions" | "elev", dec = 1) =>
    `Promedio 4 semanas previas: ${fmt(avg(k), dec)} (${fmtDelta(thisWeek[k] - avg(k), dec)})`;
  const status = typeof sp.strava === "string" ? STATUS[sp.strava] : undefined;

  return (
    <>
      <PageHeader title="Entrenamientos" subtitle="Registro, volumen, rendimiento y progreso" />
      <Tabs items={ENTRENAMIENTOS_TABS} active="/entrenamientos" />

      {status && (
        <p role="status" className={`mb-4 rounded-lg border px-4 py-3 text-sm ${status.ok ? "border-accent/40 bg-accent/10 text-accent" : "border-red-400/40 bg-bad/10 text-bad"}`}>
          {status.text}
        </p>
      )}

      {!conn ? (
        <Card>
          <h2 className="mb-2 text-lg font-semibold">Conectá tu cuenta de Strava</h2>
          <p className="mb-4 max-w-2xl text-sm text-muted">
            Training Topa va a traer automáticamente todas tus actividades (y las de tu Garmin, si lo tenés sincronizado con Strava).
            El permiso es <strong className="text-foreground">solo de lectura</strong>: la app no puede publicar, editar ni borrar nada en tu Strava.
          </p>
          <a href="/api/strava/connect"
            className="inline-flex items-center gap-2 rounded-lg bg-[#FC5200] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90">
            Conectar con Strava
          </a>
        </Card>
      ) : (
        <>
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-panel px-4 py-3">
            <p className="text-sm text-muted">
              Conectado a Strava como <span className="text-foreground">{conn.athlete_name ?? "tu cuenta"}</span>
              {conn.last_sync_at && <> · última sincronización {new Date(conn.last_sync_at).toLocaleString("es-AR", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Argentina/Buenos_Aires" })}</>}
            </p>
            <div className="flex items-center gap-2">
              <SyncButton />
              <DisconnectButton />
            </div>
          </div>

          <h2 className="mb-3 text-sm font-medium text-muted">Esta semana (desde el lunes {shortDate(thisWeek.week)})</h2>
          <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Km de carrera" value={fmt(thisWeek.runKm)} unit="km" hint={vsAvg("runKm")} />
            <Stat label="Tiempo total" value={fmtDuration(thisWeek.hours * 3600)} hint={`Promedio 4 semanas previas: ${fmtDuration(avg("hours") * 3600)}`} />
            <Stat label="Sesiones" value={String(thisWeek.sessions)} hint={vsAvg("sessions")} />
            <Stat label="Desnivel positivo" value={fmt(thisWeek.elev, 0)} unit="m" hint={vsAvg("elev", 0)} />
          </div>

          <div className="mb-6 grid gap-3 lg:grid-cols-2">
            <Card title="Km de carrera por semana · últimas 12 semanas">
              <TrendChart data={byWeek.map((w) => ({ date: w.week, value: Math.round(w.runKm * 10) / 10 }))} unit="km" kind="bar" period="week" height={200} />
            </Card>
            <Card title="Horas de entrenamiento por semana · todos los deportes">
              <TrendChart data={byWeek.map((w) => ({ date: w.week, value: Math.round(w.hours * 10) / 10 }))} unit="h" kind="bar" period="week" height={200} />
            </Card>
          </div>

          <Card title="Actividades recientes">
            {acts.length === 0 ? (
              <p className="text-sm text-muted">No hay actividades en las últimas 12 semanas.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full whitespace-nowrap text-sm tabular-nums">
                  <thead className="text-left text-xs text-muted">
                    <tr>
                      <th className="py-2 pr-4 font-normal">Fecha</th>
                      <th className="py-2 pr-4 font-normal">Actividad</th>
                      <th className="py-2 pr-4 text-right font-normal">Distancia</th>
                      <th className="py-2 pr-4 text-right font-normal">Tiempo</th>
                      <th className="py-2 pr-4 text-right font-normal">Ritmo / vel.</th>
                      <th className="py-2 pr-4 text-right font-normal">FC media</th>
                      <th className="py-2 pr-4 text-right font-normal">Desnivel</th>
                      <th className="py-2 pr-4 text-right font-normal">Esfuerzo</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {acts.slice(0, 40).map((a) => (
                      <tr key={a.id} className="border-t border-line">
                        <td className="py-2 pr-4">{shortDate(a.date)} <span className="text-muted">{a.time}</span></td>
                        <td className="max-w-[18rem] py-2 pr-4">
                          <div className="truncate">
                            {gymByStrava.has(a.id)
                              ? <Link href={`/entrenamientos/gimnasio/${gymByStrava.get(a.id)}`} className="hover:text-accent">{a.name}</Link>
                              : a.name}
                          </div>
                          <div className="text-xs text-muted">{sportLabel(a.sport)}{isRun(a.sport) && runKind(a.workout) ? ` · ${runKind(a.workout)}` : ""}{gymByStrava.has(a.id) ? " · ver series" : ""}</div>
                        </td>
                        <td className="py-2 pr-4 text-right">{a.dist ? `${fmt(a.dist / 1000, 2)} km` : "—"}</td>
                        <td className="py-2 pr-4 text-right">{fmtDuration(a.moving)}</td>
                        <td className="py-2 pr-4 text-right">
                          {isRun(a.sport) ? `${fmtPace(a.speed)} /km` : isRide(a.sport) && a.speed ? `${fmt(a.speed * 3.6)} km/h` : "—"}
                        </td>
                        <td className="py-2 pr-4 text-right">{a.hr ? `${fmt(a.hr, 0)} lpm` : "—"}</td>
                        <td className="py-2 pr-4 text-right">{a.elev ? `${fmt(a.elev, 0)} m` : "—"}</td>
                        <td className="py-2 pr-4 text-right">{a.effort ? fmt(a.effort, 0) : "—"}</td>
                        <td className="py-2 text-right">
                          <a href={`https://www.strava.com/activities/${a.id}`} target="_blank" rel="noopener noreferrer"
                            className="text-xs font-medium text-[#FC5200] hover:underline">Ver en Strava</a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="mt-4 text-right text-xs text-muted">Datos de actividades: Powered by Strava</p>
          </Card>
        </>
      )}
    </>
  );
}
