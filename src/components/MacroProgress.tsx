// Barra de progreso de un macro: cuánto llevás, cuál es el objetivo y cuánto te falta.
import { fmt } from "@/lib/format";

export function MacroProgress({ label, unit, eaten, target, overOk = false }: {
  label: string; unit: string; eaten: number; target: number | null;
  /** Pasarse no es malo (proteínas): no cambia a color de alerta. */
  overOk?: boolean;
}) {
  if (target === null || target === 0) {
    return (
      <div>
        <div className="flex items-baseline justify-between text-sm">
          <span className="text-muted">{label}</span>
          <span className="tabular-nums">{fmt(eaten, 0)} {unit}</span>
        </div>
        <p className="mt-1 text-xs text-muted">Sin objetivo para este día</p>
      </div>
    );
  }
  const pct = eaten / target;
  const left = target - eaten;
  const over = left < 0 && !overOk;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="text-muted">{label}</span>
        <span className="tabular-nums">
          <span className="font-semibold">{fmt(eaten, 0)}</span>
          <span className="text-muted"> / {fmt(target, 0)} {unit}</span>
        </span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-foreground/5"
        role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={target} aria-valuenow={eaten}>
        <div className={`h-full rounded-full ${over ? "bg-warn" : "bg-accent"}`} style={{ width: `${Math.min(pct, 1) * 100}%` }} />
      </div>
      <p className={`mt-1 text-xs tabular-nums ${over ? "text-warn" : "text-muted"}`}>
        {over ? `▲ Te pasaste ${fmt(-left, 0)} ${unit}` : left <= 0 ? `✓ Objetivo cumplido${left < 0 ? ` (+${fmt(-left, 0)} ${unit})` : ""}` : `Te faltan ${fmt(left, 0)} ${unit}`}
        <span className="text-muted"> · {fmt(pct * 100, 0)}%</span>
      </p>
    </div>
  );
}
