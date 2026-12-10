// Semáforo de recuperación: el veredicto del día y las señales de Garmin que lo explican.
import type { Level, Signal } from "@/lib/recovery";

export const LEVEL_UI: Record<Level, { icon: string; text: string; bg: string; dot: string }> = {
  ok: { icon: "●", text: "text-good", bg: "bg-good/10", dot: "bg-good" },
  warn: { icon: "▲", text: "text-warn", bg: "bg-warn/10", dot: "bg-warn" },
  bad: { icon: "■", text: "text-bad", bg: "bg-bad/10", dot: "bg-bad" },
};

export function RecoveryLight({ ready }: {
  ready: { signals: Signal[]; verdict: { level: Level; title: string; text: string } } | null;
}) {
  if (!ready) {
    return <p className="rounded-lg bg-foreground/5 px-3 py-2 text-sm text-muted">Sin datos de Garmin de anoche: no hay semáforo de recuperación.</p>;
  }
  const v = LEVEL_UI[ready.verdict.level];
  return (
    <div className={`rounded-lg ${v.bg} p-3`}>
      <p className={`flex items-center gap-2 text-xl font-semibold ${v.text}`}>
        <span aria-hidden className="text-base">{v.icon}</span>{ready.verdict.title}
      </p>
      <p className="mt-0.5 text-sm text-muted">{ready.verdict.text}</p>
      <ul className="mt-2 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
        {ready.signals.map((s) => (
          <li key={s.label} className="flex items-baseline gap-1.5" title={s.text}>
            <span aria-hidden className={`text-xs ${LEVEL_UI[s.level].text}`}>{LEVEL_UI[s.level].icon}</span>
            <span className="whitespace-nowrap">{s.label}</span>
            <span className="truncate text-xs text-muted">{s.text.split(/[.:,(]/)[0]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
