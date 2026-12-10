// Tarjetas chicas del panel Hoy: balance del día, pasos y peso resumido.
// Son del lado del servidor (sin interacción): HTML y SVG simples.
import { fmt } from "@/lib/format";
import { avgDateAt, avgDelta, withAvg, type Raw } from "@/lib/weightAvg";
import { Chip } from "@/components/WeightTrend";

const empty = (t: string) => <p className="rounded-lg border border-dashed border-line px-3 py-6 text-center text-sm text-muted">{t}</p>;

/** Balance energético: lo que comiste menos lo que gastaste según Garmin. Déficit = verde. */
export function EnergyBalance({ intake, burn, partial, yesterday }: {
  intake: number; burn: number | null; partial: boolean; yesterday: { intake: number; burn: number } | null;
}) {
  if (burn == null) return empty("Todavía no hay gasto de Garmin para hoy. Se actualiza con el reloj.");
  const bal = intake - burn; // negativo = déficit
  const deficit = bal < 0;
  const SCALE = 1000; // la barra llega al borde con ±1000 kcal
  const w = Math.min(Math.abs(bal), SCALE) / SCALE * 50;
  const yBal = yesterday ? yesterday.intake - yesterday.burn : null;
  return (
    <div>
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className={`text-3xl font-semibold tabular-nums ${deficit ? "text-good" : "text-warn"}`}>
          {bal > 0 ? "+" : bal < 0 ? "−" : ""}{fmt(Math.abs(bal), 0)}
        </span>
        <span className="text-sm text-muted">kcal · {deficit ? "déficit" : bal === 0 ? "parejo" : "superávit"}</span>
      </p>
      {/* barra divergente: centro = 0; a la izquierda déficit, a la derecha superávit */}
      <div className="relative mt-3 h-3 rounded-full bg-foreground/5" role="img"
        aria-label={`${deficit ? "Déficit" : "Superávit"} de ${fmt(Math.abs(bal), 0)} kcal`}>
        <div className={`absolute inset-y-0 rounded-full ${deficit ? "bg-good" : "bg-warn"}`}
          style={deficit ? { right: "50%", width: `${w}%` } : { left: "50%", width: `${w}%` }} />
        <div className="absolute inset-y-[-3px] left-1/2 w-px bg-foreground/40" />
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-muted"><span>déficit</span><span>0</span><span>superávit</span></div>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
        <div><dt className="text-xs text-muted">Comiste</dt><dd className="tabular-nums">{fmt(intake, 0)} kcal</dd></div>
        <div><dt className="text-xs text-muted">Gastaste{partial ? " (hasta ahora)" : ""}</dt><dd className="tabular-nums">{fmt(burn, 0)} kcal</dd></div>
      </dl>
      {partial && <p className="mt-2 text-xs text-muted">El gasto de Garmin sigue sumando durante el día: a la mañana el déficit se ve más chico o más grande de lo que va a terminar.</p>}
      {yBal != null && (
        <p className="mt-1 text-xs text-muted">Ayer cerraste con <span className={yBal < 0 ? "text-good" : "text-warn"}>{yBal < 0 ? "déficit" : "superávit"} de {fmt(Math.abs(yBal), 0)} kcal</span>.</p>
      )}
    </div>
  );
}

/** Pasos de hoy contra la meta del reloj, y los últimos 7 días en barritas. */
export function Steps({ days, goal }: { days: { date: string; steps: number | null }[]; goal: number }) {
  const today = days.at(-1);
  if (!today || today.steps == null) return empty("Sin pasos de Garmin para hoy todavía.");
  const pct = Math.min(today.steps / goal, 1);
  const done = today.steps >= goal;
  const max = Math.max(goal, ...days.map((d) => d.steps ?? 0));
  const avg = days.slice(0, -1).filter((d) => d.steps != null);
  const avg7 = avg.length ? avg.reduce((s, d) => s + d.steps!, 0) / avg.length : null;
  return (
    <div>
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-3xl font-semibold tabular-nums">{fmt(today.steps, 0)}</span>
        <span className="text-sm text-muted">de {fmt(goal, 0)}</span>
        {done && <span className="text-sm text-good">✓ meta cumplida</span>}
      </p>
      <div className="mt-3 h-2 rounded-full bg-foreground/5">
        <div className={`h-full rounded-full ${done ? "bg-good" : "bg-accent"}`} style={{ width: `${pct * 100}%` }} />
      </div>
      <div className="relative mt-4 flex h-16 items-end gap-1.5" role="img" aria-label="Pasos de los últimos 7 días">
        {days.map((d, i) => (
          <div key={d.date} className="relative flex h-full flex-1 flex-col justify-end" title={`${d.date.slice(8)}/${d.date.slice(5, 7)}: ${d.steps == null ? "sin datos" : fmt(d.steps, 0)} pasos`}>
            <div className={`rounded-t ${i === days.length - 1 ? "bg-accent" : (d.steps ?? 0) >= goal ? "bg-good/60" : "bg-foreground/20"}`}
              style={{ height: `${((d.steps ?? 0) / max) * 100}%`, minHeight: d.steps ? 2 : 0 }} />
          </div>
        ))}
        <div aria-hidden className="pointer-events-none absolute inset-x-0 border-t border-dashed border-foreground/30" style={{ bottom: `${(goal / max) * 100}%` }} />
      </div>
      <p className="mt-2 text-xs text-muted">Últimos 7 días · línea punteada = meta{avg7 != null ? ` · promedio ${fmt(avg7, 0)}` : ""}</p>
    </div>
  );
}

/** Peso: media móvil de 7 días con su cambio semanal y una línea chica de las últimas 4 semanas. */
export function WeightMini({ raw }: { raw: Raw[] }) {
  if (!raw.length) return empty("Cargá tu primer pesaje para ver la tendencia.");
  const rows = withAvg(raw);
  const { cur, delta } = avgDelta(rows, 7);
  const last = rows.at(-1)!;
  const curDate = avgDateAt(rows, last.date);
  const pts = rows.filter((r) => r.avg != null && r.t >= last.t - 28 * 86400e3);
  let line = null;
  if (pts.length >= 2) {
    const vs = pts.map((p) => p.avg!); const lo = Math.min(...vs) - 0.2, hi = Math.max(...vs) + 0.2;
    const t0 = pts[0].t, t1 = pts.at(-1)!.t || t0 + 1;
    const xy = pts.map((p) => [((p.t - t0) / Math.max(t1 - t0, 1)) * 300, 56 - ((p.avg! - lo) / (hi - lo)) * 52]);
    line = (
      <svg viewBox="0 0 300 60" className="mt-3 h-14 w-full" preserveAspectRatio="none" role="img" aria-label="Media móvil de peso, últimas 4 semanas">
        <polyline points={xy.map((p) => p.join(",")).join(" ")} fill="none" stroke="var(--trend)" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <div>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-3xl font-semibold tabular-nums">{fmt(cur ?? last.value, 1)} kg</span>
        <span className="text-xs text-muted">{cur != null ? `media 7 días${curDate && curDate !== last.date ? ` al ${curDate.slice(8)}/${curDate.slice(5, 7)}` : ""}` : "último pesaje"}</span>
        <Chip d={delta} days={7} goalDown />
      </p>
      {line ?? <p className="mt-3 text-xs text-muted">Con 2 pesajes en una semana aparece la línea de tendencia.</p>}
      <p className="mt-1 text-xs text-muted">Último pesaje: {last.date.slice(8)}/{last.date.slice(5, 7)} · {fmt(last.value, 1)} kg</p>
    </div>
  );
}
