"use client";
// Simulador: "¿y si hago X kcal de déficit por día?". Mueve el slider y ves peso y % de grasa estimados al llegar.
import { useState } from "react";

const nf = (n: number, d = 1) => n.toLocaleString("es-AR", { minimumFractionDigits: d, maximumFractionDigits: d });
const KCAL_PER_KG = 7700, FAT_SHARE = 0.75;

export function ProjectionSimulator({ start, days, targetLabel, anchor, observed }: {
  start: number; days: number; targetLabel: string;
  anchor: { weight: number; fatKg: number; date: string } | null;
  /** Déficit que viene mostrando la tendencia del peso (kcal/día), si se puede calcular. */
  observed: number | null;
}) {
  const [def, setDef] = useState(() => Math.max(0, Math.min(1000, Math.round((observed != null && observed > 100 ? observed : 400) / 50) * 50)));
  const lost = (def * days) / KCAL_PER_KG;
  const end = start - lost;
  const fatEnd = anchor ? Math.max(0, anchor.fatKg - FAT_SHARE * Math.max(0, anchor.weight - end)) : null;
  return (
    <div>
      <label className="block text-sm">
        <span className="flex items-baseline justify-between">
          <span>Déficit por día</span>
          <span className="text-lg font-semibold tabular-nums">{def.toLocaleString("es-AR")} kcal</span>
        </span>
        <input type="range" min={0} max={1000} step={50} value={def} onChange={(e) => setDef(Number(e.target.value))}
          className="mt-2 w-full accent-[var(--trend)]" aria-label="Déficit por día en kcal" />
        <span className="flex justify-between text-[11px] text-muted"><span>0</span><span>500</span><span>1.000</span></span>
      </label>
      <dl className="mt-4 grid grid-cols-3 gap-3 text-center">
        <div className="rounded-lg bg-foreground/[0.04] p-3">
          <dt className="text-xs text-muted">Ritmo</dt>
          <dd className="text-lg font-semibold tabular-nums">−{nf((def * 7) / KCAL_PER_KG, 2)}</dd>
          <dd className="text-[11px] text-muted">kg por semana</dd>
        </div>
        <div className="rounded-lg bg-foreground/[0.04] p-3">
          <dt className="text-xs text-muted">Peso {targetLabel}</dt>
          <dd className="text-lg font-semibold tabular-nums text-trend">{nf(end)} kg</dd>
          <dd className="text-[11px] text-muted">−{nf(lost)} kg</dd>
        </div>
        <div className="rounded-lg bg-foreground/[0.04] p-3">
          <dt className="text-xs text-muted">% grasa estimado</dt>
          <dd className="text-lg font-semibold tabular-nums">{fatEnd != null ? `${nf((fatEnd / end) * 100)} %` : "—"}</dd>
          <dd className="text-[11px] text-muted">{anchor ? `hoy ${nf((anchor.fatKg / anchor.weight) * 100)} % (ISAK)` : "falta un ISAK"}</dd>
        </div>
      </dl>
      {observed != null && <p className="mt-3 text-xs text-muted">Tu tendencia de peso de las últimas semanas equivale a {observed > 0 ? `un déficit de ~${Math.round(observed).toLocaleString("es-AR")} kcal/día` : "un superávit (el peso no viene bajando)"}.</p>}
      <details className="mt-2 text-xs text-muted">
        <summary className="cursor-pointer">Supuestos</summary>
        <ul className="mt-1 list-disc space-y-0.5 pl-4">
          <li>Arranca del peso de tendencia de hoy ({nf(start)} kg) y faltan {days} días.</li>
          <li>7.700 kcal de déficit ≈ 1 kg menos. Es un promedio: el cuerpo se adapta y el ritmo real suele frenar un poco.</li>
          <li>De lo que se baja, ~3/4 es grasa (déficit moderado, con proteína alta y fuerza).</li>
          <li>El % de grasa parte del último ISAK{anchor ? ` (${anchor.date.slice(8)}/${anchor.date.slice(5, 7)})` : ""}, nunca de la balanza.</li>
          <li>No incluye agua ni glucógeno: en días puntuales el peso puede moverse 1 kg para cualquier lado.</li>
        </ul>
      </details>
    </div>
  );
}
