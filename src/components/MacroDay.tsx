"use client";
// Macros del día: 3 anillos concéntricos (afuera grasas, al medio carbos, adentro proteínas) que se llenan hacia el objetivo,
// calorías en el centro y una fila por macro. Tocando un macro se ve de qué comidas vino.
import { useState } from "react";
import { MEAL_TYPES } from "@/lib/types";

export type Macros = { kcal: number | null; f: number | null; c: number | null; p: number | null };
export type MealMacros = { type: string; kcal: number | null; f: number | null; c: number | null; p: number | null };
type Key = "f" | "c" | "p";

const MACROS: { key: Key; label: string; color: string; r: number }[] = [
  { key: "f", label: "Grasas", color: "var(--fat)", r: 54 },
  { key: "c", label: "Carbos", color: "var(--carbs)", r: 44 },
  { key: "p", label: "Proteínas", color: "var(--prot)", r: 34 },
];
const STROKE = 8;
const nf = (n: number) => Math.round(n).toLocaleString("es-AR");
/** Pasarse de proteínas no es un problema en definición: no se pinta como exceso. */
const overIsBad = (k: Key) => k !== "p";

function Rings({ eaten, target, onPick }: { eaten: Macros; target: Macros | null; onPick: (k: Key) => void }) {
  const kcal = eaten.kcal ?? 0, tk = target?.kcal ?? null;
  const left = tk != null ? tk - kcal : null;
  return (
    <div className="relative h-44 w-44 shrink-0">
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
        {MACROS.map((m) => {
          const C = 2 * Math.PI * m.r;
          const v = eaten[m.key] ?? 0, t = target?.[m.key] ?? 0;
          const pct = t ? v / t : 0;
          const extra = t && pct > 1 && overIsBad(m.key) ? Math.min(pct - 1, 1) : 0;
          return (
            <g key={m.key} onClick={() => onPick(m.key)} className="cursor-pointer">
              <circle cx="60" cy="60" r={m.r} fill="none" stroke="var(--foreground)" strokeOpacity={0.07} strokeWidth={STROKE} />
              {pct > 0 && <circle className="anim-ring" cx="60" cy="60" r={m.r} fill="none" stroke={m.color} strokeWidth={STROKE}
                strokeLinecap={pct >= 1 ? "butt" : "round"} strokeDasharray={`${Math.min(pct, 1) * C} ${C}`} />}
              {extra > 0 && <circle className="anim-ring" cx="60" cy="60" r={m.r} fill="none" stroke="var(--over)" strokeWidth={STROKE}
                strokeDasharray={`${extra * C} ${C}`} style={{ animationDelay: "350ms" }} />}
            </g>
          );
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 grid place-content-center text-center leading-tight">
        <span className="text-base font-semibold tabular-nums">{nf(kcal)}</span>
        <span className="text-[10px] tabular-nums text-muted">{tk != null ? `/ ${nf(tk)} kcal` : "kcal"}</span>
        {left != null && (
          <span className={`text-[10px] tabular-nums ${left < 0 ? "text-bad" : "text-muted"}`}>{left < 0 ? `${nf(-left)} de más` : `${nf(left)} restantes`}</span>
        )}
      </div>
    </div>
  );
}

export function MacroDay({ eaten, target, meals = [], label }: { eaten: Macros; target: Macros | null; meals?: MealMacros[]; label?: string | null }) {
  const [open, setOpen] = useState<Key | null>(null);
  const p = eaten.p ?? 0, tp = target?.p ?? null;
  const pp = tp ? p / tp : null;
  const badge = pp == null ? null : pp >= 0.9 ? { cls: "bg-good/15 text-good", icon: "✓" } : pp >= 0.6 ? { cls: "bg-warn/15 text-warn", icon: "▲" } : { cls: "bg-bad/15 text-bad", icon: "■" };
  const breakdown = (k: Key) => MEAL_TYPES
    .map((t) => ({ label: t.label, v: meals.filter((m) => m.type === t.value).reduce((s, m) => s + (m[k] ?? 0), 0), has: meals.some((m) => m.type === t.value) }))
    .filter((x) => x.has);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {badge && tp != null ? (
          <span className={`rounded-full px-3 py-1 text-sm font-semibold tabular-nums ${badge.cls}`}>
            <span aria-hidden className="mr-1 text-xs">{badge.icon}</span>Proteína {nf(p)}/{nf(tp)} g
          </span>
        ) : null}
        {label && <span className="rounded-full bg-foreground/5 px-2.5 py-0.5 text-xs text-muted">{label}</span>}
      </div>
      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
        <Rings eaten={eaten} target={target} onPick={(k) => setOpen(open === k ? null : k)} />
        <ul className="w-full min-w-0 flex-1 space-y-1">
          {MACROS.map((m) => {
            const v = eaten[m.key] ?? 0, t = target?.[m.key] ?? null;
            const pct = t ? v / t : 0;
            const over = t != null && v > t;
            const bad = over && overIsBad(m.key);
            const isOpen = open === m.key;
            return (
              <li key={m.key} className={m.key === "p" ? "rounded-lg bg-prot/[0.07] px-2 py-1" : "px-2 py-1"}>
                <button type="button" className="w-full text-left" onClick={() => setOpen(isOpen ? null : m.key)} aria-expanded={isOpen}>
                  <span className="flex items-baseline justify-between gap-2 text-sm">
                    <span className={`flex items-center gap-1.5 ${m.key === "p" ? "font-semibold" : ""}`}>
                      <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: m.color }} />{m.label}
                    </span>
                    <span className="tabular-nums">
                      <span className="font-semibold">{nf(v)}</span>
                      <span className="text-muted"> / {t != null ? nf(t) : "—"} g</span>
                      {over && <span className={`ml-1.5 text-xs ${bad ? "text-bad" : "text-good"}`}>{bad ? "▲ " : "✓ "}+{nf(v - t!)} g</span>}
                    </span>
                  </span>
                  {t != null && (
                    <span className="mt-1 flex h-2 overflow-hidden rounded-full bg-foreground/[0.07]">
                      <span className="anim-bar h-full" style={{ width: `${(over ? t / v : pct) * 100}%`, background: m.color }} />
                      {over && <span className="anim-bar h-full" style={{ width: `${(1 - t / v) * 100}%`, background: bad ? "var(--over)" : m.color, opacity: bad ? 1 : 0.5 }} />}
                    </span>
                  )}
                </button>
                {isOpen && (
                  <p className="mt-1 text-xs tabular-nums text-muted">
                    <span className="text-foreground">{m.label} {nf(v)} g</span>
                    {breakdown(m.key).length ? ` · ${breakdown(m.key).map((b) => `${b.label} ${nf(b.v)}`).join(" · ")}` : " · sin comidas cargadas"}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      {meals.length === 0 && <p className="mt-3 text-center text-sm text-muted">Todavía no cargaste comidas hoy.</p>}
      {meals.length > 0 && <p className="mt-2 text-xs text-muted">Tocá un macro o un anillo para ver de qué comidas vino.</p>}
    </div>
  );
}
