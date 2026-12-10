"use client";
// Proyección de peso hasta una fecha (ej. Búzios): tendencia de las últimas semanas, línea punteada hacia adelante y banda de incertidumbre.
import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Projection } from "@/lib/projection";

const nf = (n: number, d = 1) => n.toLocaleString("es-AR", { minimumFractionDigits: d, maximumFractionDigits: d });
const ts = (iso: string) => Date.parse(`${iso}T12:00:00Z`);
const dm = (t: number) => { const d = new Date(t); return `${d.getUTCDate()}/${d.getUTCMonth() + 1}`; };

export function WeightProjection({ p, today, target, targetLabel, raw }: {
  p: Projection; today: string; target: string; targetLabel: string; raw: { date: string; value: number }[];
}) {
  const pts = new Map(p.points.map((x) => [x.date, { ...x, t: ts(x.date) } as Record<string, unknown> & { t: number }]));
  for (const r of raw) if (pts.has(r.date)) pts.get(r.date)!.weight = r.value;
  const rows = [...pts.values()];
  const losing = p.perWeek < -0.05;
  return (
    <div>
      <p className="text-sm">
        Al ritmo actual (<span className={`tabular-nums ${losing ? "text-good" : "text-warn"}`}>{p.perWeek > 0 ? "+" : "−"}{nf(Math.abs(p.perWeek), 2)} kg por semana</span>)
        llegarías a {targetLabel} con <span className="text-xl font-semibold tabular-nums">{nf(p.end)} kg</span>
        <span className="text-muted tabular-nums"> (entre {nf(p.low)} y {nf(p.high)})</span>.
      </p>
      <p className="mt-1 text-xs text-muted tabular-nums">
        {losing ? `Ese ritmo equivale a un déficit de unas ${nf(p.deficit, 0)} kcal por día.` : "Por ahora el peso no viene bajando: no hay déficit visible."}
        {p.isak && ` Desde tu ISAK del ${dm(ts(p.isak.date))}: masa grasa de ${nf(p.isak.fatKg)} kg (${nf(p.isak.fatPct)} %) a ~${nf(p.isak.fatKgEnd)} kg (${nf(p.isak.fatPctEnd)} %)${p.isak.sum6 != null && p.isak.sum6End != null ? `; suma de 6 pliegues de ${nf(p.isak.sum6)} a ~${nf(p.isak.sum6End)} mm` : ""} (estimado: 3/4 de lo que bajás es grasa).`}
        {!p.isak && " Sin estudio ISAK cargado: no hay proyección de composición."}
      </p>
      <div className="mt-3" style={{ height: 180 }} role="img" aria-label="Proyección de peso">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="var(--line)" vertical={false} />
            <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={dm}
              stroke="var(--muted)" tick={{ fontSize: 11 }} tickLine={false} axisLine={{ stroke: "var(--line)" }} minTickGap={24} />
            <YAxis domain={["auto", "auto"]} stroke="var(--muted)" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={44}
              tickFormatter={(v: number) => nf(v)} />
            <ReferenceLine x={ts(today)} stroke="var(--muted)" strokeDasharray="2 3" label={{ value: "Hoy", fill: "var(--muted)", fontSize: 11, position: "insideTopLeft" }} />
            <Tooltip cursor={{ stroke: "var(--muted)", strokeDasharray: "3 3" }} content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const r = payload[0].payload as { t: number; trend?: number; proj?: number; band?: [number, number]; weight?: number };
              return (
                <div className="rounded-lg border border-line bg-background px-3 py-2 text-xs shadow-lg">
                  <p className="mb-1 text-muted">{new Date(r.t).toLocaleDateString("es-AR", { day: "numeric", month: "short", timeZone: "UTC" })}</p>
                  {r.weight != null && <p className="tabular-nums">Pesaje: {nf(r.weight)} kg</p>}
                  {r.trend != null && <p className="tabular-nums">Tendencia: {nf(r.trend)} kg</p>}
                  {r.proj != null && r.trend == null && <p className="font-medium tabular-nums">Proyección: {nf(r.proj)} kg</p>}
                  {r.band && r.trend == null && <p className="tabular-nums text-muted">Rango: {nf(r.band[0])}–{nf(r.band[1])} kg</p>}
                </div>
              );
            }} />
            <Area dataKey="band" stroke="none" fill="var(--trend)" fillOpacity={0.15} isAnimationActive={false} />
            <Line dataKey="weight" stroke="none" dot={{ r: 3, fill: "var(--muted)", fillOpacity: 0.6, stroke: "none" }} isAnimationActive={false} />
            <Line dataKey="trend" stroke="var(--trend)" strokeWidth={2} dot={false} isAnimationActive={false} />
            <Line dataKey="proj" stroke="var(--trend)" strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        <span className="flex items-center gap-1.5"><span className="inline-block h-0.5 w-4 bg-trend" />Tendencia</span>
        <span className="flex items-center gap-1.5"><span className="inline-block h-0 w-4 border-t-2 border-dashed border-trend" />Proyección</span>
        <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-4 rounded-sm bg-trend/15" />Rango probable</span>
        <span>Basado en {p.n} pesajes desde el {dm(ts(p.fromDate))}</span>
      </p>
    </div>
  );
}
