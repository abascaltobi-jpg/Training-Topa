"use client";
// Tendencia de peso: pesajes sueltos en gris y la media móvil de 7 días (teal) encima.
// Arriba, la media de hoy y cuánto cambió contra hace 7 y 30 días.
import { useState } from "react";
import { Area, CartesianGrid, ComposedChart, ReferenceLine, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from "recharts";

import { avgAt, avgDateAt, DAY, iso, withAvg, type Raw } from "@/lib/weightAvg";

const nf = (n: number, d = 1) => n.toLocaleString("es-AR", { minimumFractionDigits: d, maximumFractionDigits: d });
const dmy = (t: number) => new Date(t).toLocaleDateString("es-AR", { day: "numeric", month: "short", timeZone: "UTC" }).replace(".", "");
const RANGES = [{ d: 30, l: "30 d" }, { d: 90, l: "90 d" }, { d: 180, l: "180 d" }, { d: 0, l: "Todo" }];

export function Chip({ d, days, big, goalDown }: { d: number | null; days: number; big?: boolean; goalDown: boolean }) {
  const size = big ? "px-2.5 py-1 text-sm" : "px-2 py-0.5 text-xs";
  if (d == null) return <span className={`rounded-full bg-foreground/5 ${size} text-muted`}>{days} d: sin datos</span>;
  const flat = Math.abs(d) < 0.05;
  const good = goalDown ? d < 0 : d > 0;
  const cls = flat ? "bg-foreground/5 text-muted" : good ? "bg-good/15 text-good" : "bg-bad/15 text-bad";
  return (
    <span className={`rounded-full font-medium tabular-nums ${size} ${cls}`}>
      <span aria-hidden>{flat ? "=" : d < 0 ? "↓" : "↑"}</span> {flat ? "0,0" : `${d > 0 ? "+" : "−"}${nf(Math.abs(d))}`} kg
      <span className="font-normal opacity-80"> · {days} d</span>
    </span>
  );
}

export function WeightTrend({ raw, goalDown = true, target }: { raw: Raw[]; goalDown?: boolean; target?: number | null }) {
  const [range, setRange] = useState(90);
  if (!raw.length) return <p className="rounded-lg border border-dashed border-line px-3 py-8 text-center text-sm text-muted">Cargá tu primer pesaje para ver la tendencia.</p>;
  const all = withAvg(raw);
  const last = all.at(-1)!;
  const cur = avgAt(all, last.date);
  const curDate = avgDateAt(all, last.date);
  const delta = (days: number) => {
    const ref = avgAt(all, iso(last.t - days * DAY));
    return cur != null && ref != null && all[0].date <= iso(last.t - days * DAY) ? cur - ref : null;
  };
  const rows = range ? all.filter((r) => r.t >= last.t - range * DAY) : all;
  const data = rows.flatMap((r) => (r.avg != null ? [r.value, r.avg] : [r.value]));
  // El eje sigue el rango real de los datos: la meta solo se dibuja si queda cerca (si no, se aclara abajo).
  const showTarget = target != null && data.length > 0 && target >= Math.min(...data) - 3 && target <= Math.max(...data) + 3;
  const vals = data.concat(showTarget ? [target!] : []);
  const domain: [number, number] = [Math.floor((Math.min(...vals) - 0.5) * 2) / 2, Math.ceil((Math.max(...vals) + 0.5) * 2) / 2];

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <p>
          <span className="text-3xl font-semibold tabular-nums">{nf(cur ?? last.value)} kg</span>
          <span className="ml-1.5 text-xs text-muted">{cur != null ? `media 7 días${curDate && curDate !== last.date ? ` al ${curDate.slice(8)}/${curDate.slice(5, 7)}` : ""}` : "último pesaje"}</span>
        </p>
        <Chip d={delta(7)} days={7} big goalDown={goalDown} />
        <Chip d={delta(30)} days={30} goalDown={goalDown} />
      </div>
      <div className="mb-2 flex gap-1 text-xs print:hidden" role="group" aria-label="Rango">
        {RANGES.map((r) => (
          <button key={r.d} type="button" onClick={() => setRange(r.d)} aria-pressed={range === r.d}
            className={`rounded-full px-2.5 py-1 ${range === r.d ? "bg-foreground/10 font-medium" : "text-muted hover:bg-foreground/5"}`}>{r.l}</button>
        ))}
      </div>
      {rows.length < 2 ? (
        <p className="grid h-[200px] place-items-center rounded-lg border border-dashed border-line px-6 text-center text-sm text-muted">Con 2 pesajes o más en este rango vas a ver el gráfico.</p>
      ) : (
        <div style={{ height: 210 }} role="img" aria-label="Tendencia de peso">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid stroke="var(--line)" vertical={false} />
              <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={dmy}
                stroke="var(--muted)" tick={{ fontSize: 11 }} tickLine={false} axisLine={{ stroke: "var(--line)" }} minTickGap={28} />
              <YAxis domain={domain} tickCount={5} allowDecimals stroke="var(--muted)" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={40}
                tickFormatter={(v: number) => nf(v)} />
              {showTarget && (
                <ReferenceLine y={target!} stroke="var(--muted)" strokeDasharray="4 4"
                  label={{ value: `meta ${nf(target)}`, fill: "var(--muted)", fontSize: 11, position: "insideBottomRight" }} />
              )}
              <Tooltip cursor={{ stroke: "var(--muted)", strokeDasharray: "3 3" }} content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const r = payload[0].payload as (typeof rows)[number];
                return (
                  <div className="rounded-lg border border-line bg-background px-3 py-2 text-xs shadow-lg tabular-nums">
                    <p className="font-medium">{dmy(r.t)} · {nf(r.value)} kg</p>
                    <p className="text-muted">Media 7d: {r.avg != null ? `${nf(r.avg)} kg` : "—"}</p>
                  </div>
                );
              }} />
              <Area type="monotone" dataKey="avg" stroke="var(--trend)" strokeWidth={2.5} fill="var(--trend)" fillOpacity={0.08}
                connectNulls dot={false} activeDot={{ r: 5, stroke: "var(--panel)", strokeWidth: 2, fill: "var(--trend)" }} isAnimationActive animationDuration={450} baseValue={domain[0]} />
              <Scatter dataKey="value" fill="var(--muted)" fillOpacity={0.5} shape={(p: { cx?: number; cy?: number }) => <circle cx={p.cx} cy={p.cy} r={3} fill="var(--muted)" fillOpacity={0.5} />} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
      <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        <span className="flex items-center gap-1.5"><span className="inline-block h-1.5 w-1.5 rounded-full bg-muted/50" />Cada pesaje</span>
        <span className="flex items-center gap-1.5"><span className="inline-block h-0.5 w-4 bg-trend" />Media 7 días</span>
        {showTarget && <span className="flex items-center gap-1.5"><span className="inline-block w-4 border-t border-dashed border-muted" />Meta</span>}
        {target != null && !showTarget && <span>Meta {nf(target)} kg (fuera del rango del gráfico)</span>}
        <span className="print:hidden">Tocá o pasá el dedo por el gráfico para ver cada día</span>
      </p>
    </div>
  );
}
