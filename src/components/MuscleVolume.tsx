// Series de la semana (lunes a domingo) por grupo muscular, con la franja recomendada de 10 a 20 series.
import { fmt } from "@/lib/format";

const GROUPS: { label: string; keys: string[]; zone: "sup" | "abs" | "pierna" }[] = [
  { label: "Pecho", keys: ["Chest"], zone: "sup" },
  { label: "Espalda", keys: ["Lats", "Trapezius"], zone: "sup" },
  { label: "Hombros", keys: ["Shoulders"], zone: "sup" },
  { label: "Bíceps", keys: ["Biceps"], zone: "sup" },
  { label: "Tríceps", keys: ["Triceps"], zone: "sup" },
  { label: "Cuádriceps", keys: ["Quadriceps"], zone: "pierna" },
  { label: "Isquios", keys: ["Hamstrings"], zone: "pierna" },
  { label: "Abs", keys: ["Abdominals"], zone: "abs" },
];
const LOW = 10, HIGH = 20;
const n = (v: number) => fmt(v, Number.isInteger(v) ? 0 : 1);

export function MuscleVolume({ byMuscle }: { byMuscle: Record<string, number> }) {
  const rows = GROUPS.map((g) => ({ ...g, sets: g.keys.reduce((s, k) => s + (byMuscle[k] ?? 0), 0) }));
  const max = Math.max(HIGH + 4, ...rows.map((r) => Math.ceil(r.sets) + 2));
  const x = (v: number) => `${(v / max) * 100}%`;
  const shortUpper = rows.filter((r) => r.zone !== "pierna" && r.sets < LOW);
  const legs = rows.filter((r) => r.zone === "pierna").reduce((s, r) => s + r.sets, 0);

  return (
    <div>
      <ul className="space-y-2">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center gap-3 text-sm" title={`${r.label}: ${n(r.sets)} series esta semana`}>
            <span className="w-20 shrink-0 text-muted">{r.label}</span>
            <span className="relative h-4 flex-1">
              {/* franja 10–20 series */}
              <span className="absolute inset-y-0 rounded-sm bg-foreground/[0.07]" style={{ left: x(LOW), width: x(HIGH - LOW) }} />
              {r.sets > 0 && (
                <span className="absolute inset-y-[3px] left-0 rounded-r bg-accent" style={{ width: x(r.sets) }} />
              )}
            </span>
            <span className={`w-8 shrink-0 text-right tabular-nums ${r.sets === 0 ? "text-muted" : ""}`}>{n(r.sets)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-1 flex gap-3 text-[11px] text-muted">
        <span className="w-20 shrink-0" />
        <span className="relative h-4 flex-1">
          <span className="absolute -translate-x-1/2" style={{ left: x(LOW) }}>{LOW}</span>
          <span className="absolute -translate-x-1/2" style={{ left: x(HIGH) }}>{HIGH}</span>
        </span>
        <span className="w-8 shrink-0" />
      </div>
      <p className="mt-2 flex items-center gap-1.5 text-xs text-muted">
        <span className="inline-block h-2.5 w-4 rounded-sm bg-foreground/10" />Franja recomendada: {LOW} a {HIGH} series por semana · el músculo principal suma 1 serie y los secundarios ½
      </p>
      <div className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
        {shortUpper.length === 0 ? (
          <p className="text-good">✓ Tren superior y abs: todos en 10 series o más.</p>
        ) : (
          <p className="text-warn">▲ Por debajo de 10 series: {shortUpper.map((r) => `${r.label.toLowerCase()} (${n(r.sets)})`).join(", ")}.</p>
        )}
        {legs === 0 ? (
          <p className="text-bad">■ Pierna en 0 esta semana: sumale aunque sea una sesión corta.</p>
        ) : (
          <p className="text-good">✓ Pierna: {n(legs)} series esta semana.</p>
        )}
      </div>
    </div>
  );
}
