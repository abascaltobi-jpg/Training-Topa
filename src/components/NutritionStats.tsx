// Tarjetas de Nutrición: promedios 7/30 días contra el objetivo y adherencia a proteína.
import { fmt } from "@/lib/format";
import type { averages, proteinAdherence } from "@/lib/nutritionStats";

type Avg = ReturnType<typeof averages>;
type Adh = ReturnType<typeof proteinAdherence>;

const ROWS = [
  { k: "kcal", label: "Calorías", unit: "kcal", dot: "" },
  { k: "f", label: "Grasas", unit: "g", dot: "bg-fat" },
  { k: "c", label: "Carbos", unit: "g", dot: "bg-carbs" },
  { k: "p", label: "Proteínas", unit: "g", dot: "bg-prot" },
] as const;

/** Estado: calorías por encima del 105 % = atención; proteína por debajo del 95 % = atención. Grasas y carbos, informativo. */
function status(k: string, pct: number) {
  if (k === "kcal") return pct > 1.05 ? { icon: "▲", cls: "text-warn", t: "por encima" } : { icon: "✓", cls: "text-good", t: "en objetivo" };
  if (k === "p") return pct >= 0.95 ? { icon: "✓", cls: "text-good", t: "en meta" } : { icon: "▼", cls: "text-warn", t: "por debajo" };
  return null;
}

export function NutritionAverages({ rows }: { rows: Avg[] }) {
  if (rows.every((r) => !r.days)) return <p className="text-sm text-muted">Todavía no hay días completos con comidas cargadas.</p>;
  return (
    <div>
      <table className="w-full text-sm tabular-nums">
        <thead className="text-xs text-muted">
          <tr>
            <th className="py-1 text-left font-normal" />
            {rows.map((r) => (
              <th key={r.of} className="py-1 text-right font-normal">
                {r.of} días <span className="block text-[11px]">{r.days} cargados</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {ROWS.map((row) => (
            <tr key={row.k}>
              <th scope="row" className="py-2 text-left font-normal">
                {row.dot && <span className={`mr-1.5 inline-block h-2 w-2 rounded-full ${row.dot}`} aria-hidden />}{row.label}
              </th>
              {rows.map((r) => {
                if (!r.eaten || !r.target) return <td key={r.of} className="text-right text-muted">—</td>;
                const v = r.eaten[row.k], t = r.target[row.k];
                const pct = t ? v / t : 0;
                const st = status(row.k, pct);
                return (
                  <td key={r.of} className="py-2 text-right">
                    <span className="font-medium">{fmt(v, 0)}</span>
                    <span className="text-xs text-muted"> / {fmt(t, 0)} {row.unit}</span>
                    <span className={`block text-xs ${st?.cls ?? "text-muted"}`} title={st?.t}>
                      {st && <span aria-hidden>{st.icon} </span>}{fmt(pct * 100, 0)} %
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-muted">
        Promedio de los días completos con comidas cargadas (hoy no cuenta porque no terminó). El objetivo también se promedia: cambia si el día es de entreno o de descanso.
      </p>
    </div>
  );
}

export function ProteinAdherence({ a, okPct }: { a: Adh; okPct: number }) {
  if (!a.logged) return <p className="text-sm text-muted">Todavía no hay días completos con comidas cargadas.</p>;
  return (
    <div>
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
        <p>
          <span className={`text-3xl font-semibold tabular-nums ${a.pct! >= 0.8 ? "text-good" : "text-warn"}`}>{fmt(a.pct! * 100, 0)} %</span>
          <span className="ml-1.5 text-sm text-muted">de los días en meta ({a.ok} de {a.logged})</span>
        </p>
        <p className="text-sm">
          Racha: <span className="font-medium tabular-nums">{a.current}</span> {a.current === 1 ? "día" : "días"}
          <span className="text-muted"> · mejor {a.best}</span>
        </p>
      </div>
      <ol className="mt-4 grid grid-cols-10 gap-1" aria-label="Proteína día por día, últimos 30 días">
        {a.days.map((d) => (
          <li key={d.date}
            title={`${d.date.slice(8)}/${d.date.slice(5, 7)}: ${d.p == null ? "sin comidas cargadas" : `${fmt(d.p, 0)} de ${fmt(d.target, 0)} g${d.met ? " ✓" : ""}`}`}
            className={`grid h-6 place-items-center rounded text-[10px] ${d.met === null ? "bg-foreground/[0.04] text-muted" : d.met ? "bg-prot/80 text-white" : "bg-st-low/30 text-warn"}`}>
            {d.met === null ? "·" : d.met ? "✓" : "▼"}
          </li>
        ))}
      </ol>
      <p className="mt-2 text-xs text-muted">
        En meta = al menos el {fmt(okPct * 100, 0)} % del objetivo de proteína del día. Un día sin comidas cargadas corta la racha.
        {a.todayMet ? " Hoy ya llegaste: suma a la racha." : ""}
      </p>
    </div>
  );
}
