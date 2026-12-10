// Macros del día: anillo de calorías (consumidas / objetivo) y barras de grasas, carbos y proteínas, en ese orden.
import { fmt } from "@/lib/format";
import { MacroProgress } from "./MacroProgress";

export type Macros = { kcal: number | null; f: number | null; c: number | null; p: number | null };

function KcalRing({ eaten, target }: { eaten: number; target: number | null }) {
  const R = 52, C = 2 * Math.PI * R;
  const pct = target ? eaten / target : 0;
  const over = target ? eaten > target : false;
  return (
    <div className="relative h-36 w-36 shrink-0" role="img"
      aria-label={target ? `Calorías: ${fmt(eaten, 0)} de ${fmt(target, 0)}${over ? ", te pasaste" : ""}` : `Calorías: ${fmt(eaten, 0)}`}>
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
        <circle cx="60" cy="60" r={R} fill="none" stroke="var(--foreground)" strokeOpacity={0.07} strokeWidth="10" />
        {target ? (
          <circle cx="60" cy="60" r={R} fill="none" stroke={over ? "var(--warn)" : "var(--accent)"} strokeWidth="10"
            strokeLinecap="round" strokeDasharray={`${Math.min(pct, 1) * C} ${C}`} />
        ) : null}
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">
        <span className={`text-2xl font-semibold tabular-nums ${over ? "text-warn" : ""}`}>{fmt(eaten, 0)}</span>
        <span className="text-xs tabular-nums text-muted">{target ? `/ ${fmt(target, 0)} kcal` : "kcal"}</span>
      </div>
    </div>
  );
}

export function MacroDay({ eaten, target, label }: { eaten: Macros; target: Macros | null; label?: string | null }) {
  const kcal = eaten.kcal ?? 0, p = eaten.p ?? 0;
  const over = target?.kcal ? kcal - target.kcal : null;
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {target?.p ? (
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium tabular-nums ${p >= target.p ? "bg-accent/15 text-good" : "bg-foreground/5"}`}>
            {p >= target.p ? "✓ " : ""}Proteínas {fmt(p, 0)} g / {fmt(target.p, 0)} g
          </span>
        ) : null}
        {label && <span className="rounded-full bg-foreground/5 px-2.5 py-0.5 text-xs text-muted">{label}</span>}
      </div>
      <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
        <div className="flex flex-col items-center">
          <KcalRing eaten={kcal} target={target?.kcal ?? null} />
          {over !== null && (
            <p className={`mt-1 text-xs tabular-nums ${over > 0 ? "text-warn" : "text-muted"}`}>
              {over > 0 ? `▲ Te pasaste ${fmt(over, 0)} kcal` : over === 0 ? "Justo en el objetivo" : `Te faltan ${fmt(-over, 0)} kcal`}
            </p>
          )}
        </div>
        <div className="w-full min-w-0 flex-1 space-y-3">
          <MacroProgress label="Grasas" unit="g" eaten={eaten.f ?? 0} target={target?.f ?? null} />
          <MacroProgress label="Carbohidratos" unit="g" eaten={eaten.c ?? 0} target={target?.c ?? null} />
          {/* Pasarse de proteínas no es un problema: no se pinta como alerta. */}
          <MacroProgress label="Proteínas" unit="g" eaten={p} target={target?.p ?? null} overOk />
        </div>
      </div>
    </div>
  );
}
