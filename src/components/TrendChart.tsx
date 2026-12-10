"use client";
// Gráfico de evolución en el tiempo. Una sola medida por gráfico (nunca dos escalas mezcladas).
//  - kind="line": puntos de cada medición + línea. Si viene `avg`, la línea es el promedio móvil
//    y los puntos quedan grises de fondo (sirve para el peso, que varía mucho día a día).
//  - kind="bar": una barra por día (calorías, proteínas).
import {
  Bar, CartesianGrid, ComposedChart, Line, ReferenceArea, ReferenceLine, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis,
} from "recharts";

export type Point = { date: string; value: number; avg?: number | null };

// Colores del tema (cambian solos entre modo claro y oscuro)
const ACCENT = "var(--accent)";
const MUTED = "var(--muted)";
const GRID = "var(--line)";
const PANEL = "var(--panel)";

const ts = (iso: string) => Date.parse(`${iso}T12:00:00Z`);
const dm = (t: number) => {
  const d = new Date(t);
  return `${d.getUTCDate()}/${d.getUTCMonth() + 1}`;
};
const nf = (n: number, dec: number) =>
  n.toLocaleString("es-AR", { minimumFractionDigits: dec, maximumFractionDigits: dec });

export function TrendChart({
  data, unit, decimals = 1, kind = "line", avgLabel, target, height = 220, period = "day",
  pointLabel = "Cada pesaje", band, bandLabel = "Rango normal", targetLabel = "Objetivo",
}: {
  data: Point[]; unit: string; decimals?: number; kind?: "line" | "bar";
  avgLabel?: string; target?: number; height?: number;
  /** Nombre de los puntos grises cuando hay promedio (ej. "Cada noche"). */
  pointLabel?: string;
  /** Franja de referencia [mín, máx] (ej. tu rango normal de HRV). */
  band?: [number, number]; bandLabel?: string; targetLabel?: string;
  /** "week": cada punto es una semana (la fecha es el lunes). */
  period?: "day" | "week";
}) {
  if (data.length < 2) {
    return (
      <div className="grid place-items-center rounded-lg border border-dashed border-line text-center text-sm text-muted" style={{ height }}>
        <p className="px-6">Con al menos 2 registros acá vas a ver el gráfico de evolución.</p>
      </div>
    );
  }
  const rows = data.map((d) => ({ ...d, t: ts(d.date) }));
  const hasAvg = rows.some((r) => r.avg != null);
  const pad = kind === "bar" ? (period === "week" ? 3.5 : 0.5) * 86400e3 : 0;

  return (
    <div style={{ height }} role="img" aria-label={`Gráfico de evolución en ${unit}`}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis
            dataKey="t" type="number" scale="time" domain={[`dataMin - ${pad}`, `dataMax + ${pad}`]}
            tickFormatter={dm} stroke={MUTED} tick={{ fontSize: 11 }} tickLine={false} axisLine={{ stroke: GRID }}
            minTickGap={24}
          />
          <YAxis
            stroke={MUTED} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={44}
            domain={kind === "bar" ? [0, "auto"] : ["auto", "auto"]}
            tickFormatter={(v: number) => nf(v, kind === "bar" ? 0 : decimals > 0 ? 1 : 0)}
          />
          {band && <ReferenceArea y1={band[0]} y2={band[1]} fill="var(--foreground)" fillOpacity={0.06} stroke="none" ifOverflow="extendDomain" />}
          {target !== undefined && (
            <ReferenceLine y={target} stroke={MUTED} strokeDasharray="4 4"
              label={{ value: `${targetLabel} ${nf(target, 0)}`, fill: MUTED, fontSize: 11, position: "insideTopRight" }} />
          )}
          <Tooltip
            cursor={kind === "bar" ? { fill: "var(--foreground)", fillOpacity: 0.05 } : { stroke: MUTED, strokeDasharray: "3 3" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const r = payload[0].payload as (typeof rows)[number];
              return (
                <div className="rounded-lg border border-line bg-background px-3 py-2 text-xs shadow-lg">
                  <p className="mb-1 text-muted">{period === "week" ? "Semana del " : ""}{new Date(r.t).toLocaleDateString("es-AR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}</p>
                  <p className="font-medium tabular-nums">{nf(r.value, decimals)} {unit}</p>
                  {r.avg != null && <p className="tabular-nums text-muted">{avgLabel}: {nf(r.avg, decimals)} {unit}</p>}
                </div>
              );
            }}
          />
          {kind === "bar" ? (
            <Bar dataKey="value" fill={ACCENT} radius={[4, 4, 0, 0]} maxBarSize={period === "week" ? 28 : 18} isAnimationActive={false} />
          ) : hasAvg ? (
            <>
              <Scatter dataKey="value" fill={MUTED} fillOpacity={0.55} isAnimationActive={false} />
              <Line dataKey="avg" stroke={ACCENT} strokeWidth={2} dot={false} activeDot={{ r: 5, stroke: PANEL, strokeWidth: 2 }} isAnimationActive={false} connectNulls />
            </>
          ) : (
            <Line dataKey="value" stroke={ACCENT} strokeWidth={2} dot={{ r: 4, fill: ACCENT, stroke: PANEL, strokeWidth: 2 }}
              activeDot={{ r: 6, stroke: PANEL, strokeWidth: 2 }} isAnimationActive={false} />
          )}
        </ComposedChart>
      </ResponsiveContainer>
      {(hasAvg || band) && (
        <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
          {hasAvg && <span className="flex items-center gap-1.5"><span className="inline-block h-2 w-2 rounded-full" style={{ background: MUTED }} />{pointLabel}</span>}
          {hasAvg && <span className="flex items-center gap-1.5"><span className="inline-block h-0.5 w-4" style={{ background: ACCENT }} />{avgLabel}</span>}
          {band && <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-4 rounded-sm bg-foreground/10" />{bandLabel} ({nf(band[0], 0)}–{nf(band[1], 0)} {unit})</span>}
        </p>
      )}
    </div>
  );
}
