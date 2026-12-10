"use client";
// Gimnasio: músculos, ejercicios y sesiones con filtro por músculo instantáneo (todo en el teléfono, sin recargar).
// El músculo elegido se guarda en la URL (?musculo=) sin navegar, así se puede compartir o volver atrás.
import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { fmt, shortDate } from "@/lib/format";
import { MUSCLE_ES } from "@/lib/gym";
import { BodyMap } from "@/components/BodyMap";
import { TrendChart } from "@/components/TrendChart";
import { Card } from "@/components/ui";

export type MuscleRow = { m: string; now: number; avg: number };
export type ExerciseRow = {
  name: string; label: string; muscles: string[]; sessions: number; lastDate: string;
  best: string; bestE1rm: number | null; recentE1rm: number | null;
};
export type SessionRow = {
  id: number | string; date: string; time: string; name: string; routine: string | null; exercises: string;
  muscles: string[]; sets: number; tons: number; duration: string; avgHr: number | null;
};

const exerciseHref = (name: string) => `/entrenamientos/gimnasio/ejercicio?nombre=${encodeURIComponent(name)}`;
const role = (muscles: string[], sel: string | null) => {
  if (!sel) return null;
  const i = muscles.findIndex((m) => m === sel || (sel === "Glutes" && m === "Abductors"));
  return i < 0 ? null : i === 0 ? "principal" : "secundario";
};

export function GymExplorer({ muscles, scale, byMuscle, exercisesBy, weekly, exercises, sessions, unknown, initial }: {
  muscles: MuscleRow[]; scale: number; byMuscle: Record<string, number>;
  exercisesBy: Record<string, { name: string; sets: number }[]>;
  weekly: Record<string, { date: string; value: number }[]>;
  exercises: ExerciseRow[]; sessions: SessionRow[]; unknown: number; initial: string | null;
}) {
  const [sel, setSel] = useState<string | null>(initial);
  const [, startTransition] = useTransition();
  const pick = (m: string | null) => {
    const next = m === sel ? null : m;
    startTransition(() => setSel(next));
    const url = new URL(window.location.href);
    if (next) url.searchParams.set("musculo", next); else url.searchParams.delete("musculo");
    window.history.replaceState(null, "", url);
  };
  // Atrás/adelante del navegador
  useEffect(() => {
    const on = () => setSel(new URL(window.location.href).searchParams.get("musculo"));
    window.addEventListener("popstate", on);
    return () => window.removeEventListener("popstate", on);
  }, []);

  const selName = sel ? MUSCLE_ES[sel] ?? sel : null;
  const shownEx = sel
    ? exercises.filter((e) => role(e.muscles, sel)).sort((a, b) => (role(a.muscles, sel) === "principal" ? 0 : 1) - (role(b.muscles, sel) === "principal" ? 0 : 1))
    : exercises;
  const shownSessions = sel ? sessions.filter((s) => role(s.muscles, sel)) : sessions;
  const chip = sel && (
    <p className="mb-3 flex flex-wrap items-center gap-2 text-sm animate-[fadein_.2s_ease-out]">
      <span className="rounded-full bg-accent/15 px-2.5 py-0.5 text-accent">Filtrado: {selName}</span>
      <button onClick={() => pick(null)} className="text-xs text-muted hover:text-accent">✕ ver todos</button>
    </p>
  );

  return (
    <>
      <Card title={sel ? `Músculos trabajados · últimos 7 días · ${selName}` : "Músculos trabajados · últimos 7 días"} className="mb-6">
        {muscles.length === 0 ? (
          <p className="text-sm text-muted">Sin series en las últimas 5 semanas.</p>
        ) : (
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,22rem)_1fr]">
            <BodyMap values={byMuscle} exercises={exercisesBy} thresholds={[5, 10]} caption="Series por músculo en los últimos 7 días"
              selected={sel} onSelect={pick} />
            <div>
              <div className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${sel ? "mb-4 grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
                <div className="overflow-hidden">
                  {sel && (
                    <div className="rounded-lg border border-line p-3">
                      <p className="mb-1 text-sm font-medium">{selName}: series por semana · últimas 12 semanas</p>
                      <TrendChart key={sel} data={weekly[sel] ?? []} unit="series" decimals={1} kind="bar" period="week" height={140} />
                    </div>
                  )}
                </div>
              </div>
              <p className="mb-2 text-xs text-muted">Tocá un músculo para filtrar la pantalla{sel ? "; tocalo de nuevo para ver todos" : ""}.</p>
              <ul className="space-y-1">
                {muscles.map((r) => (
                  <li key={r.m} className={`transition-opacity duration-200 ${sel && sel !== r.m ? "opacity-40 hover:opacity-80" : ""}`}>
                    <button onClick={() => pick(r.m)} aria-pressed={sel === r.m}
                      className={`-mx-2 grid w-[calc(100%+1rem)] grid-cols-[7.5rem_1fr_6.5rem] items-center gap-3 rounded-lg px-2 py-1 text-left text-sm transition-colors duration-200 hover:bg-foreground/5 ${sel === r.m ? "bg-foreground/5 font-medium ring-1 ring-foreground/30" : ""}`}>
                      <span>{MUSCLE_ES[r.m]}</span>
                      <div className="relative h-3 rounded-full bg-foreground/5">
                        <div className="absolute inset-y-0 rounded-full bg-foreground/5" style={{ left: `${(10 / scale) * 100}%`, width: `${(10 / scale) * 100}%` }} />
                        <div className="absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: `${(r.now / scale) * 100}%` }} />
                        <div className="absolute -inset-y-1 w-0.5 bg-foreground/70" style={{ left: `${(r.avg / scale) * 100}%` }} title="Promedio de las 4 semanas anteriores" />
                      </div>
                      <span className="text-right tabular-nums">
                        {fmt(r.now, r.now % 1 ? 1 : 0)} <span className="text-xs font-normal text-muted">/ {fmt(r.avg, 1)} prom.</span>
                      </span>
                    </button>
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
                {unknown > 0 && ` Hay ${unknown} series sin identificar que no se cuentan: ponéles nombre en Garmin Connect.`}
              </p>
            </div>
          </div>
        )}
      </Card>

      <Card title={sel ? `Ejercicios de ${selName!.toLowerCase()} · récords y 1RM estimado` : "Ejercicios · récords y 1RM estimado"} className="mb-6">
        {chip}
        {sel && shownEx.length === 0 && <p className="text-sm text-muted">Ningún ejercicio de las últimas 4 semanas trabaja {selName!.toLowerCase()}.</p>}
        <div key={`ex-${sel}`} className="overflow-x-auto animate-[fadein_.25s_ease-out]">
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
              {shownEx.map((e) => (
                <tr key={e.name} className="border-t border-line">
                  <td className="py-2 pr-4">
                    <Link href={exerciseHref(e.name)} className="hover:text-accent">{e.label}</Link>
                    {role(e.muscles, sel) && <span className="ml-2 rounded-full bg-foreground/5 px-2 py-0.5 text-xs text-muted">{role(e.muscles, sel)}</span>}
                    <div className="text-xs text-muted">{e.muscles.map((m) => MUSCLE_ES[m] ?? m).join(", ") || "—"}</div>
                  </td>
                  <td className="py-2 pr-4 text-right">{e.sessions}</td>
                  <td className="py-2 pr-4 text-right">{shortDate(e.lastDate)}</td>
                  <td className="py-2 pr-4 text-right">{e.best}</td>
                  <td className="py-2 pr-4 text-right">{e.bestE1rm ? `${fmt(e.bestE1rm, 1)} kg` : "—"}</td>
                  <td className="py-2 text-right">{e.recentE1rm ? `${fmt(e.recentE1rm, 1)} kg` : <span className="text-muted">—</span>}</td>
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

      <Card title={sel ? `Sesiones con ${selName!.toLowerCase()}` : "Sesiones"}>
        {chip}
        <div key={`se-${sel}`} className="overflow-x-auto animate-[fadein_.25s_ease-out]">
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
              {shownSessions.slice(0, 60).map((s) => (
                <tr key={s.id} className="border-t border-line">
                  <td className="py-2 pr-4">{shortDate(s.date)} <span className="text-muted">{s.time}</span></td>
                  <td className="max-w-[18rem] py-2 pr-4">
                    <div className="flex items-center gap-2">
                      <Link href={`/entrenamientos/gimnasio/${s.id}`} className="truncate hover:text-accent">{s.name}</Link>
                      {s.routine && <span className="shrink-0 rounded-full bg-foreground/5 px-2 py-0.5 text-xs text-muted">{s.routine}</span>}
                    </div>
                    <div className="truncate text-xs text-muted">{s.exercises}</div>
                  </td>
                  <td className="py-2 pr-4 text-right">{s.sets}</td>
                  <td className="py-2 pr-4 text-right">{fmt(s.tons, 1)} t</td>
                  <td className="py-2 pr-4 text-right">{s.duration}</td>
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
