"use client";
// Dispersión para ver si dos cosas van juntas, con la r de Pearson explicada en criollo.
import { CartesianGrid, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from "recharts";

type P = { x: number; y: number; date: string; label: string };
const nf = (n: number, d = 2) => n.toLocaleString("es-AR", { minimumFractionDigits: d, maximumFractionDigits: d });

export function CorrelationScatter({ points, r, rText, xLabel, yLabel, xUnit, yUnit, min = 5, empty }: {
  points: P[]; r: number | null; rText: string | null; xLabel: string; yLabel: string; xUnit: string; yUnit: string; min?: number; empty: string;
}) {
  if (points.length < min) {
    return <p className="rounded-lg border border-dashed border-line px-3 py-8 text-center text-sm text-muted">{empty} Hay {points.length} de {min} puntos necesarios.</p>;
  }
  return (
    <div>
      <div style={{ height: 200 }} role="img" aria-label={`${yLabel} según ${xLabel}`}>
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 8, right: 8, bottom: 16, left: 0 }}>
            <CartesianGrid stroke="var(--line)" />
            <XAxis type="number" dataKey="x" name={xLabel} domain={["auto", "auto"]} stroke="var(--muted)" tick={{ fontSize: 11 }} tickLine={false}
              label={{ value: `${xLabel} (${xUnit})`, position: "insideBottom", offset: -10, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis type="number" dataKey="y" name={yLabel} domain={["auto", "auto"]} stroke="var(--muted)" tick={{ fontSize: 11 }} tickLine={false} width={44} />
            <Tooltip cursor={{ strokeDasharray: "3 3" }} content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as P;
              return (
                <div className="rounded-lg border border-line bg-background px-3 py-2 text-xs shadow-lg tabular-nums">
                  <p className="font-medium">{p.label} · {p.date.slice(8)}/{p.date.slice(5, 7)}</p>
                  <p>{xLabel}: {p.x} {xUnit}</p><p>{yLabel}: {p.y} {yUnit}</p>
                </div>
              );
            }} />
            <Scatter data={points} fill="var(--accent)" fillOpacity={0.8} />
          </ScatterChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-1 text-xs text-muted">Eje vertical: {yLabel} ({yUnit}). {points.length} puntos.</p>
      {r != null && <p className="mt-2 text-sm"><span className="font-medium tabular-nums">r = {nf(r)}</span> · {rText}</p>}
    </div>
  );
}
