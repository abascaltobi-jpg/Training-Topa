// Mapa de calor: series efectivas por grupo muscular en las últimas semanas.
// Cada celda lleva el número (no solo el color): ámbar < 10, verde 10–20, rojo > 20.
import { GROUPS, type MuscleWeek } from "@/lib/muscleWeek";

const n = (v: number) => v.toLocaleString("es-AR", { maximumFractionDigits: 1 });
const cls = (v: number, extra: boolean) =>
  v === 0 ? "bg-foreground/[0.04] text-muted"
    : extra ? "bg-foreground/10"
    : v < 10 ? "bg-st-low/25" : v > 20 ? "bg-st-high/30" : "bg-st-ok/30";

export function MuscleHeatmap({ weeks: asc }: { weeks: MuscleWeek[] }) {
  const weeks = [...asc].reverse(); // la semana actual primero (en el celular es la que se ve sin desplazar)
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-0.5 text-xs tabular-nums">
        <thead>
          <tr>
            <th className="sticky left-0 bg-panel" />
            {weeks.map((w, i) => (
              <th key={w.start} className={`px-1 pb-1 text-center font-normal ${i === 0 ? "text-foreground" : "text-muted"}`}>
                {i === 0 ? "Esta" : `${Number(w.start.slice(8))}/${Number(w.start.slice(5, 7))}`}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {GROUPS.map((g) => (
            <tr key={g.key}>
              <th scope="row" className="sticky left-0 bg-panel pr-2 text-left font-normal">{g.label}</th>
              {weeks.map((w) => {
                const gw = w.groups[g.key];
                return (
                  <td key={w.start} className={`h-7 min-w-9 rounded text-center ${cls(gw.sets, g.zone === "extra")}`}
                    title={`${g.label}, semana del ${w.start.slice(8)}/${w.start.slice(5, 7)}: ${n(gw.sets)} series${gw.exercises.length ? ` · ${gw.exercises.map((e) => `${e.name} ${n(e.sets)}`).join(", ")}` : ""}`}>
                    {gw.sets ? n(gw.sets) : "·"}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-3 rounded-sm bg-st-low/25" />menos de 10</span>
        <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-3 rounded-sm bg-st-ok/30" />10–20</span>
        <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-3 rounded-sm bg-st-high/30" />más de 20</span>
        <span>Series efectivas: principal 1, secundario ½, sin calentamiento</span>
      </div>
    </div>
  );
}
