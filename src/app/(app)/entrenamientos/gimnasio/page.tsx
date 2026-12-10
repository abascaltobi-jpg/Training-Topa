// Gimnasio: sesiones de fuerza, series por grupo muscular, ejercicios con récords y 1RM estimado.
import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { addDays, fmt, fmtDelta, shortDate, todayISO } from "@/lib/format";
import { MUSCLE_ES, MUSCLE_ORDER, exercisesByMuscle, loadGym, setsByMuscle, summarizeExercises } from "@/lib/gym";
import { fmtDuration, weekStart } from "@/lib/training";
import { loadPlan, routineFor } from "@/lib/plan";
import { ENTRENAMIENTOS_TABS, Tabs } from "@/components/Tabs";
import { BodyMap } from "@/components/BodyMap";
import { TrendChart } from "@/components/TrendChart";
import { Card, PageHeader, Stat } from "@/components/ui";
import { GarminSync } from "@/components/GarminSync";
import { garminSyncConfigured, lastGarminData, lastGarminRun } from "@/lib/garminSync";


export const metadata: Metadata = { title: "Gimnasio" };

const exerciseHref = (name: string) => `/entrenamientos/gimnasio/ejercicio?nombre=${encodeURIComponent(name)}`;

export default async function GimnasioPage() {
  const supabase = await createClient();
  const [gLast, gRun] = await Promise.all([lastGarminData(supabase), lastGarminRun()]);
  const garmin = <div className="mb-4"><GarminSync lastData={gLast} run={gRun} configured={garminSyncConfigured()} /></div>;
  const today = todayISO();
  const [{ sessions, catalog }, plan] = await Promise.all([loadGym(supabase), loadPlan(supabase)]);

  const thisMonday = weekStart(today);
  const from12 = addDays(thisMonday, -7 * 11);
  const weeks = Array.from({ length: 12 }, (_, i) => addDays(from12, 7 * i));
  const inWeek = (w: string) => sessions.filter((s) => weekStart(s.date) === w);
  const byWeek = weeks.map((w) => {
    const list = inWeek(w);
    return {
      week: w, sessions: list.length,
      sets: list.reduce((n, s) => n + s.sets.length, 0),
      tons: list.reduce((n, s) => n + s.volume, 0) / 1000,
    };
  });
  const thisWeek = byWeek.at(-1)!;
  const prev4 = byWeek.slice(-5, -1);
  const avg = (k: "sessions" | "sets" | "tons") => prev4.reduce((n, w) => n + w[k], 0) / 4;

  // Series por grupo muscular: últimos 7 días contra el promedio semanal de las 4 semanas anteriores
  const last7 = sessions.filter((s) => s.date > addDays(today, -7));
  const prev28 = sessions.filter((s) => s.date <= addDays(today, -7) && s.date > addDays(today, -35));
  const now = setsByMuscle(last7, catalog);
  const before = setsByMuscle(prev28, catalog);
  const muscles = MUSCLE_ORDER.map((m) => ({ m, now: now.byMuscle[m] ?? 0, avg: (before.byMuscle[m] ?? 0) / 4 }))
    .filter((r) => r.now > 0 || r.avg > 0);
  const scale = Math.max(20, ...muscles.map((r) => Math.max(r.now, r.avg)));

  const exercises = summarizeExercises(sessions, addDays(today, -28), catalog)
    .sort((a, b) => b.lastDate.localeCompare(a.lastDate) || b.sessions - a.sessions);

  if (!sessions.length) {
    return (
      <>
        <PageHeader title="Entrenamientos" subtitle="Registro, volumen, rendimiento y progreso" />
        <Tabs items={ENTRENAMIENTOS_TABS} active="/entrenamientos/gimnasio" />
        {garmin}
        <Card><p className="text-sm text-muted">Todavía no hay sesiones de fuerza. Se cargan solas desde Garmin dos veces por día.</p></Card>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Entrenamientos" subtitle="Registro, volumen, rendimiento y progreso" />
      <Tabs items={ENTRENAMIENTOS_TABS} active="/entrenamientos/gimnasio" />
      {garmin}

      <h2 className="mb-3 text-sm font-medium text-muted">Esta semana (desde el lunes {shortDate(thisMonday)})</h2>
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Sesiones" value={String(thisWeek.sessions)} hint={`Promedio 4 semanas previas: ${fmt(avg("sessions"))}`} />
        <Stat label="Series" value={String(thisWeek.sets)} hint={`Promedio: ${fmt(avg("sets"), 0)} (${fmtDelta(thisWeek.sets - avg("sets"), 0)})`} />
        <Stat label="Volumen" value={fmt(thisWeek.tons)} unit="t" hint={`Kilos × repeticiones. Promedio: ${fmt(avg("tons"))} t`} />
      </div>

      <div className="mb-6 grid gap-3 lg:grid-cols-2">
        <Card title="Series por semana · últimas 12 semanas">
          <TrendChart data={byWeek.map((w) => ({ date: w.week, value: w.sets }))} unit="series" decimals={0} kind="bar" period="week" height={200} />
        </Card>
        <Card title="Volumen por semana (toneladas levantadas)">
          <TrendChart data={byWeek.map((w) => ({ date: w.week, value: Math.round(w.tons * 10) / 10 }))} unit="t" kind="bar" period="week" height={200} />
        </Card>
      </div>

      <Card title="Músculos trabajados · últimos 7 días" className="mb-6">
        {muscles.length === 0 ? (
          <p className="text-sm text-muted">Sin series en las últimas 5 semanas.</p>
        ) : (
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,22rem)_1fr]">
          <BodyMap values={now.byMuscle} exercises={exercisesByMuscle(last7, catalog)} thresholds={[5, 10]} caption="Series por músculo en los últimos 7 días" />
          <div>
            <ul className="space-y-2.5">
              {muscles.map((r) => (
                <li key={r.m} className="grid grid-cols-[7.5rem_1fr_6.5rem] items-center gap-3 text-sm">
                  <span>{MUSCLE_ES[r.m]}</span>
                  <div className="relative h-3 rounded-full bg-foreground/5">
                    {/* zona de referencia 10–20 series semanales */}
                    <div className="absolute inset-y-0 rounded-full bg-foreground/5" style={{ left: `${(10 / scale) * 100}%`, width: `${(10 / scale) * 100}%` }} />
                    <div className="absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: `${(r.now / scale) * 100}%` }} />
                    <div className="absolute -inset-y-1 w-0.5 bg-foreground/70" style={{ left: `${(r.avg / scale) * 100}%` }} title="Promedio de las 4 semanas anteriores" />
                  </div>
                  <span className="text-right tabular-nums">
                    {fmt(r.now, r.now % 1 ? 1 : 0)} <span className="text-xs text-muted">/ {fmt(r.avg, 1)} prom.</span>
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
              <span className="flex items-center gap-1.5"><span className="inline-block h-2 w-4 rounded-full bg-accent" />Últimos 7 días</span>
              <span className="flex items-center gap-1.5"><span className="inline-block h-3 w-0.5 bg-foreground/70" />Promedio semanal de las 4 semanas anteriores</span>
              <span className="flex items-center gap-1.5"><span className="inline-block h-2 w-4 rounded-full bg-foreground/10" />Zona habitual para ganar músculo: 10 a 20 series por semana</span>
            </div>
            <p className="mt-2 text-xs text-muted">
              El músculo principal de cada ejercicio cuenta 1 serie y los secundarios, media.
              {now.unknown > 0 && ` Hay ${now.unknown} series sin identificar que no se cuentan: ponéles nombre en Garmin Connect.`}
            </p>
          </div>
          </div>
        )}
      </Card>

      <Card title="Ejercicios · récords y 1RM estimado" className="mb-6">
        <div className="overflow-x-auto">
          <table className="w-full whitespace-nowrap text-sm tabular-nums">
            <thead className="text-left text-xs text-muted">
              <tr>
                <th className="py-2 pr-4 font-normal">Ejercicio</th>
                <th className="py-2 pr-4 text-right font-normal">Sesiones</th>
                <th className="py-2 pr-4 text-right font-normal">Última vez</th>
                <th className="py-2 pr-4 text-right font-normal">Mejor marca</th>
                <th className="py-2 pr-4 text-right font-normal">1RM estimado (récord)</th>
                <th className="py-2 text-right font-normal">1RM últimas 4 sem.</th>
              </tr>
            </thead>
            <tbody>
              {exercises.map((e) => (
                <tr key={e.name} className="border-t border-line">
                  <td className="py-2 pr-4">
                    <Link href={exerciseHref(e.name)} className="hover:text-accent">{catalog.label(e.name)}</Link>
                    <div className="text-xs text-muted">{catalog.muscles(e.name).map((m) => MUSCLE_ES[m] ?? m).join(", ") || "—"}</div>
                  </td>
                  <td className="py-2 pr-4 text-right">{e.sessions}</td>
                  <td className="py-2 pr-4 text-right">{shortDate(e.lastDate)}</td>
                  <td className="py-2 pr-4 text-right">
                    {e.bodyweight ? `${e.bestReps ?? "—"} reps` : e.bestWeight ? `${fmt(e.bestWeight, e.bestWeight % 1 ? 1 : 0)} kg × ${e.bestWeightReps}` : "—"}
                  </td>
                  <td className="py-2 pr-4 text-right">{e.bestE1rm ? `${fmt(e.bestE1rm, 1)} kg` : "—"}</td>
                  <td className="py-2 text-right">
                    {e.recentE1rm ? `${fmt(e.recentE1rm, 1)} kg` : <span className="text-muted">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-muted">
          1RM estimado: el peso máximo que podrías levantar una vez, calculado con la fórmula de Epley a partir de series de hasta 12 repeticiones. Es una estimación, no una medición.
          Los récords usan solo sesiones con los nombres revisados por vos: las anteriores a mayo tienen los nombres que adivinó Garmin y solo suman al volumen.
          Los abdominales se siguen por repeticiones.
        </p>
      </Card>

      <Card title="Sesiones">
        <div className="overflow-x-auto">
          <table className="w-full whitespace-nowrap text-sm tabular-nums">
            <thead className="text-left text-xs text-muted">
              <tr>
                <th className="py-2 pr-4 font-normal">Fecha</th>
                <th className="py-2 pr-4 font-normal">Sesión</th>
                <th className="py-2 pr-4 text-right font-normal">Series</th>
                <th className="py-2 pr-4 text-right font-normal">Volumen</th>
                <th className="py-2 pr-4 text-right font-normal">Duración</th>
                <th className="py-2 text-right font-normal">FC media</th>
              </tr>
            </thead>
            <tbody>
              {sessions.slice(0, 60).map((s) => (
                <tr key={s.id} className="border-t border-line">
                  <td className="py-2 pr-4">{shortDate(s.date)} <span className="text-muted">{s.time}</span></td>
                  <td className="max-w-[18rem] py-2 pr-4">
                    <div className="flex items-center gap-2">
                      <Link href={`/entrenamientos/gimnasio/${s.id}`} className="truncate hover:text-accent">{s.name}</Link>
                      {(() => {
                        const r = routineFor(s, plan.routines);
                        return r && <span className="shrink-0 rounded-full bg-foreground/5 px-2 py-0.5 text-xs text-muted">{r.routine.name}</span>;
                      })()}
                    </div>
                    <div className="truncate text-xs text-muted">
                      {[...new Set(s.sets.map((x) => x.exercise))].filter((n) => n !== "Unknown").slice(0, 4).map((n) => catalog.label(n)).join(" · ") || "Ejercicios sin identificar"}
                    </div>
                  </td>
                  <td className="py-2 pr-4 text-right">{s.sets.length}</td>
                  <td className="py-2 pr-4 text-right">{fmt(s.volume / 1000, 1)} t</td>
                  <td className="py-2 pr-4 text-right">{fmtDuration(s.durationS)}</td>
                  <td className="py-2 text-right">{s.avgHr ? `${s.avgHr} lpm` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
