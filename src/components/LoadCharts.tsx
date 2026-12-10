"use client";
// Gráficos de carga: ACWR con sus zonas, estado físico vs fatiga, y forma.
// Cada gráfico tiene una sola escala (nunca dos ejes mezclados).
import {
  Bar, CartesianGrid, Cell, ComposedChart, Line, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import type { LoadDay } from "@/lib/load";

const ts = (iso: string) => Date.parse(`${iso}T12:00:00Z`);
const dmy = (t: number) => new Date(t).toLocaleDateString("es-AR", { day: "numeric", month: "short", timeZone: "UTC" }).replace(".", "");
const nf = (n: number, d = 0) => n.toLocaleString("es-AR", { minimumFractionDigits: d, maximumFractionDigits: d });
const axis = { stroke: "var(--muted)", tick: { fontSize: 11 }, tickLine: false } as const;

function Box({ children, label }: { children: React.ReactNode; label: string }) {
  return <div className="rounded-lg border border-line bg-background px-3 py-2 text-xs shadow-lg tabular-nums"><p className="mb-1 text-muted">{label}</p>{children}</div>;
}

export function AcwrChart({ days }: { days: LoadDay[] }) {
  const rows = days.filter((d) => d.acwr != null).map((d) => ({ ...d, t: ts(d.date), v: Math.min(d.acwr!, 2.5) }));
  if (rows.length < 2) return <p className="grid h-48 place-items-center text-sm text-muted">Hacen falta 4 semanas de historia para calcularlo.</p>;
  const top = Math.max(2, Math.ceil(Math.max(...rows.map((r) => r.v)) * 4) / 4);
  return (
    <div style={{ height: 220 }} role="img" aria-label="ACWR en el tiempo">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="var(--line)" vertical={false} />
          <ReferenceArea y1={0.8} y2={1.3} fill="var(--st-ok)" fillOpacity={0.1} stroke="none" />
          <ReferenceArea y1={1.3} y2={1.5} fill="var(--st-low)" fillOpacity={0.12} stroke="none" />
          <ReferenceArea y1={1.5} y2={top} fill="var(--st-high)" fillOpacity={0.08} stroke="none" />
          <ReferenceLine y={1} stroke="var(--muted)" strokeDasharray="2 4" />
          <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={dmy} {...axis} axisLine={{ stroke: "var(--line)" }} minTickGap={28} />
          <YAxis domain={[0, top]} ticks={[0, 0.5, 0.8, 1, 1.3, 1.5, 2].filter((x) => x <= top)} {...axis} axisLine={false} width={36} tickFormatter={(v: number) => nf(v, 1)} />
          <Tooltip cursor={{ stroke: "var(--muted)", strokeDasharray: "3 3" }} content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const r = payload[0].payload as (typeof rows)[number];
            return <Box label={dmy(r.t)}><p className="font-medium">ACWR {nf(r.acwr!, 2)}</p><p className="text-muted">7 días: {nf(r.acute)} · promedio semanal (28 d): {nf(r.chronic!)}</p></Box>;
          }} />
          <Line dataKey="v" stroke="var(--foreground)" strokeWidth={2} dot={false} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export function FitnessChart({ days }: { days: LoadDay[] }) {
  const rows = days.map((d) => ({ ...d, t: ts(d.date) }));
  return (
    <div>
      <div style={{ height: 220 }} role="img" aria-label="Estado físico y fatiga">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="var(--line)" vertical={false} />
            <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={dmy} {...axis} axisLine={{ stroke: "var(--line)" }} minTickGap={28} />
            <YAxis {...axis} axisLine={false} width={36} tickFormatter={(v: number) => nf(v)} />
            <Tooltip cursor={{ stroke: "var(--muted)", strokeDasharray: "3 3" }} content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const r = payload[0].payload as (typeof rows)[number];
              return <Box label={dmy(r.t)}>
                <p><span className="text-fit">●</span> Estado físico {nf(r.ctl)}</p>
                <p><span className="text-fatigue">●</span> Fatiga {nf(r.atl)}</p>
                <p className="text-muted">Carga del día: {nf(r.load)}</p>
              </Box>;
            }} />
            <Line dataKey="ctl" stroke="var(--fit)" strokeWidth={2.5} dot={false} isAnimationActive={false} />
            <Line dataKey="atl" stroke="var(--fatigue)" strokeWidth={1.5} dot={false} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-1 flex flex-wrap gap-x-4 text-xs text-muted">
        <span className="flex items-center gap-1.5"><span className="inline-block h-0.5 w-4 bg-fit" />Estado físico (promedio de 6 semanas)</span>
        <span className="flex items-center gap-1.5"><span className="inline-block h-0.5 w-4 bg-fatigue" />Fatiga (promedio de 1 semana)</span>
      </p>
    </div>
  );
}

export function FormChart({ days }: { days: LoadDay[] }) {
  const rows = days.map((d) => ({ ...d, t: ts(d.date), pct: d.ctl > 0 ? d.tsb / d.ctl : 0 }));
  return (
    <div style={{ height: 160 }} role="img" aria-label="Forma">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="var(--line)" vertical={false} />
          <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={dmy} {...axis} axisLine={{ stroke: "var(--line)" }} minTickGap={28} />
          <YAxis {...axis} axisLine={false} width={36} tickFormatter={(v: number) => nf(v)} />
          <ReferenceLine y={0} stroke="var(--muted)" />
          <Tooltip cursor={{ fill: "var(--foreground)", fillOpacity: 0.05 }} content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const r = payload[0].payload as (typeof rows)[number];
            return <Box label={dmy(r.t)}><p className="font-medium">Forma {r.tsb > 0 ? "+" : ""}{nf(r.tsb)}</p><p className="text-muted">{r.tsb >= 0 ? "Más fresco que cargado" : "Más cargado que fresco"}</p></Box>;
          }} />
          <Bar dataKey="tsb" isAnimationActive={false} maxBarSize={6}>
            {rows.map((r) => <Cell key={r.date} fill={r.pct < -0.3 ? "var(--st-high)" : r.tsb >= 0 ? "var(--fit)" : "var(--fatigue)"} />)}
          </Bar>
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
