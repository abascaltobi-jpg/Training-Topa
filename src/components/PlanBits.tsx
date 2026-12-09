// Piezas del plan que se repiten en varias pantallas.
import Link from "next/link";
import { shortDate } from "@/lib/format";
import { PHASE_KINDS, daysBetween, nextPhase, phaseOn, phaseWeek, type Phase } from "@/lib/plan";

/** Colores por tipo de fase. El tipo siempre va escrito al lado: el color solo acompaña. */
export const PHASE_COLOR: Record<Phase["kind"], string> = {
  progresion: "bg-accent", fuerte: "bg-orange-400", descarga: "bg-sky-400", taper: "bg-violet-400", mantenimiento: "bg-slate-300",
};

/** Cartel con la fase en la que estás hoy (o la próxima, si no hay ninguna en curso). */
export function PhaseBanner({ phases, today, className = "" }: { phases: Phase[]; today: string; className?: string }) {
  const p = phaseOn(phases, today);
  const next = nextPhase(phases, today);
  if (!p) {
    return (
      <div className={`rounded-xl border border-line bg-panel p-4 text-sm ${className}`}>
        <p className="text-muted">
          Hoy no estás en ninguna fase del plan, así que las sugerencias son de progresión normal.
          {next && <> La próxima es <b className="text-foreground">{next.name}</b>, desde el {shortDate(next.start)}.</>}{" "}
          <Link href="/objetivos" className="text-accent hover:underline">Ver fases</Link>
        </p>
      </div>
    );
  }
  const total = Math.ceil((daysBetween(p.start, p.end) + 1) / 7);
  const left = daysBetween(today, p.end);
  return (
    <div className={`rounded-xl border border-line bg-panel p-4 ${className}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className={`inline-block h-2.5 w-2.5 rounded-full ${PHASE_COLOR[p.kind]}`} aria-hidden />
        <span className="text-xs uppercase tracking-wide text-muted">Fase actual · {PHASE_KINDS[p.kind].label}</span>
        <span className="font-medium">{p.name}</span>
        <span className="text-sm text-muted">
          semana {phaseWeek(p, today)} de {total} · {left === 0 ? "termina hoy" : `quedan ${left} días`} (hasta el {shortDate(p.end)})
        </span>
      </div>
      <p className="mt-1.5 text-sm text-muted">
        {p.goal && <><span className="text-foreground">{p.goal}.</span> </>}
        {PHASE_KINDS[p.kind].hint}
        {next && <> Después: <span className="text-foreground">{next.name}</span> ({PHASE_KINDS[next.kind].label.toLowerCase()}).</>}
      </p>
    </div>
  );
}
