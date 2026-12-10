// Tendencia de peso: promedio de 7 días como dato principal y cuánto cambió contra hace 7 y 30 días.
import { addDays, fmt } from "@/lib/format";
import { avgAt } from "@/lib/stats";
import { TrendChart } from "./TrendChart";

type Row = { date: string; value: number; avg: number };

function Delta({ rows, days, goalDown }: { rows: Row[]; days: number; goalDown: boolean }) {
  const last = rows.at(-1)!;
  const before = rows.filter((r) => r.date <= addDays(last.date, -days));
  const ref = before.length ? avgAt(rows, addDays(last.date, -days)) : null;
  if (ref === null) return <span className="text-muted">vs {days} días: faltan datos</span>;
  const d = last.avg - ref;
  const flat = Math.abs(d) < 0.05;
  const good = flat ? null : goalDown ? d < 0 : d > 0;
  return (
    <span className={flat ? "text-muted" : good ? "text-good" : "text-warn"}>
      <span aria-hidden>{flat ? "=" : d < 0 ? "↓" : "↑"}</span> {flat ? "0,0" : `${d > 0 ? "+" : "−"}${fmt(Math.abs(d))}`} kg
      <span className="text-muted"> vs {days} días</span>
    </span>
  );
}

export function WeightTrend({ rows, goalDown = true, target }: { rows: Row[]; goalDown?: boolean; target?: number }) {
  if (!rows.length) return <p className="text-sm text-muted">Todavía no hay pesajes. Cargalos en Cuerpo o decíselo al entrenador.</p>;
  const last = rows.at(-1)!;
  return (
    <>
      <div className="mb-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <p>
          <span className="text-3xl font-semibold tabular-nums">{fmt(last.avg)}</span>
          <span className="ml-1 text-sm text-muted">kg · promedio 7 días</span>
        </p>
        <p className="flex flex-wrap gap-x-3 text-sm tabular-nums">
          <Delta rows={rows} days={7} goalDown={goalDown} />
          <Delta rows={rows} days={30} goalDown={goalDown} />
        </p>
      </div>
      <TrendChart data={rows} unit="kg" avgLabel="Promedio 7 días" pointLabel="Cada pesaje" target={target} targetLabel="Peso objetivo" height={200} />
    </>
  );
}
