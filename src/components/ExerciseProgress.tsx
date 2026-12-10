"use client";
// Progresión de fuerza: 1RM estimado (Epley: kg × (1 + reps/30)) de cada día, con la mejor serie real en el detalle.
import { useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export type ExSeries = { name: string; label: string; points: { date: string; e1rm: number; best: string; approx?: boolean }[] };

const nf = (n: number, d = 1) => n.toLocaleString("es-AR", { minimumFractionDigits: d, maximumFractionDigits: d });
const ts = (iso: string) => Date.parse(`${iso}T12:00:00Z`);
const dm = (t: number) => { const d = new Date(t); return `${d.getUTCDate()}/${d.getUTCMonth() + 1}`; };

export function ExerciseProgress({ series, initial }: { series: ExSeries[]; initial?: string }) {
  const [sel, setSel] = useState(initial && series.some((s) => s.name === initial) ? initial : series[0]?.name);
  const s = series.find((x) => x.name === sel);
  if (!s) return <p className="text-sm text-muted">Todavía no hay ejercicios con peso registrados en 2 o más sesiones.</p>;
  const rows = s.points.map((p) => ({ ...p, t: ts(p.date) }));
  const first = rows[0], last = rows.at(-1)!;
  const best = rows.reduce((a, b) => (b.e1rm > a.e1rm ? b : a));
  const d = last.e1rm - first.e1rm;
  return (
    <div>
      <label className="block">
        <span className="sr-only">Ejercicio</span>
        <select className="input" value={sel} onChange={(e) => setSel(e.target.value)}>
          {series.map((x) => <option key={x.name} value={x.name}>{x.label}</option>)}
        </select>
      </label>
      <div className="my-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <p><span className="text-3xl font-semibold tabular-nums">{nf(last.e1rm)}</span><span className="ml-1 text-sm text-muted">kg · 1RM estimado</span></p>
        <p className="text-sm tabular-nums">
          <span className={Math.abs(d) < 0.5 ? "text-muted" : d > 0 ? "text-good" : "text-warn"}>
            <span aria-hidden>{Math.abs(d) < 0.5 ? "=" : d > 0 ? "↑" : "↓"}</span> {d > 0 ? "+" : d < 0 ? "−" : ""}{nf(Math.abs(d))} kg
          </span>
          <span className="text-muted"> desde el {dm(first.t)} · récord {nf(best.e1rm)} kg</span>
        </p>
      </div>
      <div style={{ height: 190 }} role="img" aria-label={`1RM estimado de ${s.label} en el tiempo`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="var(--line)" vertical={false} />
            <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={dm}
              stroke="var(--muted)" tick={{ fontSize: 11 }} tickLine={false} axisLine={{ stroke: "var(--line)" }} minTickGap={24} />
            <YAxis domain={["auto", "auto"]} stroke="var(--muted)" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={40}
              tickFormatter={(v: number) => nf(v, 0)} />
            <Tooltip cursor={{ stroke: "var(--muted)", strokeDasharray: "3 3" }} content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const r = payload[0].payload as (typeof rows)[number];
              return (
                <div className="rounded-lg border border-line bg-background px-3 py-2 text-xs shadow-lg">
                  <p className="mb-1 text-muted">{new Date(r.t).toLocaleDateString("es-AR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}</p>
                  <p className="font-medium tabular-nums">1RM estimado: {nf(r.e1rm)} kg{r.approx ? " (aprox)" : ""}</p>
                  <p className="tabular-nums text-muted">Mejor serie: {r.best}</p>
                  {r.approx && <p className="text-warn">Más de 12 repeticiones: estimación aproximada</p>}
                </div>
              );
            }} />
            <Line dataKey="e1rm" stroke="var(--accent)" strokeWidth={2} isAnimationActive={false}
              dot={(p: { cx?: number; cy?: number; index?: number; payload?: { approx?: boolean } }) => (
                <circle key={p.index} cx={p.cx} cy={p.cy} r={4} fill={p.payload?.approx ? "var(--panel)" : "var(--accent)"} stroke={p.payload?.approx ? "var(--accent)" : "var(--panel)"} strokeWidth={2} />
              )} activeDot={{ r: 6, stroke: "var(--panel)", strokeWidth: 2 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-1 text-xs text-muted">Se calcula con la mejor serie de cada día de hasta 12 repeticiones. Si ese día todas pasaron de 12, el punto es aproximado (hueco).</p>
    </div>
  );
}
