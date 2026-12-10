"use client";
// Series de la semana por grupo muscular, con la franja recomendada de 10 a 20 series,
// selector de semana y una mini tendencia de las últimas 4 semanas.
import { useState } from "react";
import { GROUPS, type MuscleWeek } from "@/lib/muscleWeek";
import { shortDate } from "@/lib/format";

const LOW = 10, HIGH = 20;
const n = (v: number) => v.toLocaleString("es-AR", { maximumFractionDigits: 1 });
const STATE = {
  low: { label: "bajo", icon: "▲", bar: "bg-st-low", text: "text-warn" },
  ok: { label: "en rango", icon: "✓", bar: "bg-st-ok", text: "text-good" },
  high: { label: "exceso", icon: "■", bar: "bg-st-high", text: "text-bad" },
  none: { label: "sin meta propia", icon: "", bar: "bg-muted/50", text: "text-muted" },
};
const stateOf = (v: number) => (v < LOW ? STATE.low : v > HIGH ? STATE.high : STATE.ok);

function Spark({ values, max }: { values: number[]; max: number }) {
  return (
    <svg viewBox="0 0 40 16" className="h-4 w-10 shrink-0" aria-hidden>
      <rect x="0" y={16 - (HIGH / max) * 16} width="40" height={((HIGH - LOW) / max) * 16} fill="var(--foreground)" fillOpacity={0.07} />
      {values.map((v, i) => {
        const h = Math.max(v > 0 ? 1.5 : 0, (Math.min(v, max) / max) * 16);
        return <rect key={i} x={i * 10 + 1.5} y={16 - h} width="7" height={h} rx="1" fill={i === values.length - 1 ? "var(--muted)" : "var(--muted)"} fillOpacity={i === values.length - 1 ? 1 : 0.5} />;
      })}
    </svg>
  );
}

export function MuscleVolume({ weeks, priority = true }: { weeks: MuscleWeek[]; priority?: boolean }) {
  const [wi, setWi] = useState(weeks.length - 1); // la última es la semana en curso
  const [open, setOpen] = useState<string | null>(null);
  const week = weeks[wi];
  const rows = GROUPS.map((g) => ({ ...g, ...week.groups[g.key], hist: weeks.map((w) => w.groups[g.key].sets) }));
  const max = Math.max(HIGH + 4, ...weeks.flatMap((w) => Object.values(w.groups).map((g) => Math.ceil(g.sets) + 2)));
  const x = (v: number) => `${(Math.min(v, max) / max) * 100}%`;
  const empty = rows.every((r) => r.sets === 0);
  const shortUpper = rows.filter((r) => (r.zone === "sup" || r.zone === "abs") && r.sets < LOW);
  const legs = rows.filter((r) => r.key === "cuadriceps" || r.key === "isquios").reduce((s, r) => s + r.sets, 0);
  const current = wi === weeks.length - 1;
  const sports = week.sports ?? [];
  const sportMin = sports.reduce((s, x) => s + x.minutes, 0);

  return (
    <div>
      <div className="mb-3 flex items-center gap-1 text-sm" role="group" aria-label="Semana">
        {[weeks.length - 1, weeks.length - 2].filter((i) => i >= 0).map((i) => (
          <button key={i} type="button" onClick={() => setWi(i)} aria-pressed={wi === i}
            className={`rounded-full px-3 py-1 ${wi === i ? "bg-foreground/10 font-medium" : "text-muted hover:bg-foreground/5"}`}>
            {i === weeks.length - 1 ? "Esta semana" : "Anterior"}
          </button>
        ))}
        <span className="ml-auto text-xs text-muted">desde el {shortDate(week.start)}</span>
      </div>

      {empty && !sportMin ? (
        <p className="rounded-lg border border-dashed border-line px-3 py-6 text-center text-sm text-muted">Sin sesiones de gym {current ? "esta semana" : "esa semana"}.</p>
      ) : (
        <ul className="space-y-1">
          {rows.map((r) => {
            const st = r.zone === "extra" ? STATE.none : stateOf(r.sets);
            const legZero = r.sets === 0 && r.zone === "pierna" && !sportMin;
            const isOpen = open === r.key;
            return (
              <li key={r.key}>
                <button type="button" onClick={() => setOpen(isOpen ? null : r.key)} aria-expanded={isOpen}
                  className="flex w-full items-center gap-2 rounded-md py-1 text-left text-sm hover:bg-foreground/[0.03]">
                  <span className="w-[5.5rem] shrink-0">
                    {r.label}
                    {priority && (r.zone === "sup" || r.zone === "abs") && <span className="ml-1 align-middle text-[10px] text-muted" title="Prioridad de la fase">★</span>}
                  </span>
                  <span className="relative h-4 min-w-0 flex-1">
                    <span className="absolute inset-y-0 rounded-sm bg-foreground/[0.08]" style={{ left: x(LOW), width: `${((HIGH - LOW) / max) * 100}%` }} />
                    {r.sets > 0 && <span className={`anim-bar absolute inset-y-[3px] left-0 rounded-r ${st.bar}`} style={{ width: x(r.sets) }} />}
                  </span>
                  <span className="w-[4.5rem] shrink-0 text-right tabular-nums">
                    <span className="font-medium">{n(r.sets)}</span> <span className="text-xs text-muted">series</span>
                  </span>
                  <span className={`w-4 shrink-0 text-center text-xs ${legZero ? "text-bad" : st.text}`} title={st.label}>
                    {legZero ? "■" : st.icon}
                  </span>
                  <Spark values={r.hist} max={max} />
                </button>
                {isOpen && (
                  <p className="mb-1 ml-[5.5rem] pl-2 text-xs text-muted">
                    <span className="text-foreground">{r.label} · {n(r.sets)} series ({st.label})</span><br />
                    {r.exercises.length ? r.exercises.map((e) => `${e.name} ${n(e.sets)}`).join(" · ") : "Ningún ejercicio esta semana."}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-4 rounded-sm bg-foreground/10" />10–20 series</span>
        <span className="flex items-center gap-1.5"><span className="inline-block h-2 w-3 rounded-sm bg-st-low" />▲ bajo</span>
        <span className="flex items-center gap-1.5"><span className="inline-block h-2 w-3 rounded-sm bg-st-ok" />✓ en rango</span>
        <span className="flex items-center gap-1.5"><span className="inline-block h-2 w-3 rounded-sm bg-st-high" />■ exceso</span>
        {priority && <span>★ prioridad de la fase</span>}
        <span>Barritas: últimas 4 semanas · tocá un músculo para ver los ejercicios</span>
      </div>

      {(!empty || sportMin > 0) && (
        <div className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
          {shortUpper.length === 0 ? (
            <p className="text-good">✓ Tren superior y abs: todos en 10 series o más.</p>
          ) : (
            <p className="text-warn">▲ {current ? "Todavía por" : "Quedaron por"} debajo de 10: {shortUpper.map((r) => `${r.label.toLowerCase()} (${n(r.sets)})`).join(", ")}.</p>
          )}
          {legs > 0 && <p className="text-good">✓ Pierna: {n(legs)} series (cuádriceps + isquios){sportMin ? `, más ${sports.map((s) => `${s.name.toLowerCase()} ${Math.round(s.minutes)} min`).join(", ")}` : ""}.</p>}
          {legs === 0 && sportMin > 0 && <p className="text-good">✓ Pierna: sin series de gym, pero {sports.map((s) => `${s.name.toLowerCase()} ${Math.round(s.minutes)} min`).join(", ")} cuenta como estímulo de pierna y cardio.</p>}
          {legs === 0 && !sportMin && <p className="text-bad">■ Pierna en 0 {current ? "esta semana: sumale aunque sea una sesión corta" : "esa semana"}.</p>}
          {week.unmapped > 0 && (
            <p className="text-muted"><span aria-hidden>●</span> {n(week.unmapped)} series de ejercicios sin mapear no suman a ningún músculo. <a href="/ajustes" className="text-accent hover:underline">Completarlos</a></p>
          )}
        </div>
      )}
    </div>
  );
}
