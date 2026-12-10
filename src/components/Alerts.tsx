"use client";
// Avisos arriba del panel. Se pueden descartar: quedan ocultos en este dispositivo hasta que cambie el aviso (o al día siguiente).
import Link from "next/link";
import { useSyncExternalStore } from "react";

export type Alert = { id: string; level: "warn" | "bad" | "info"; text: string; href?: string; link?: string };

const KEY = "avisos-descartados";
const listeners = new Set<() => void>();
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
const read = () => localStorage.getItem(KEY) ?? "[]";
const UI = {
  warn: { icon: "▲", cls: "border-warn/40 bg-warn/10", ic: "text-warn" },
  bad: { icon: "■", cls: "border-bad/40 bg-bad/10", ic: "text-bad" },
  info: { icon: "●", cls: "border-line bg-panel", ic: "text-muted" },
};

export function Alerts({ alerts }: { alerts: Alert[] }) {
  const raw = useSyncExternalStore(subscribe, read, () => "[]");
  const hidden = new Set<string>(JSON.parse(raw));
  const visible = alerts.filter((a) => !hidden.has(a.id));
  if (!visible.length) return null;
  const dismiss = (id: string) => {
    // Solo se guardan los avisos que siguen vigentes, para que la lista no crezca para siempre.
    const keep = [...hidden].filter((h) => alerts.some((a) => a.id === h));
    localStorage.setItem(KEY, JSON.stringify([...keep, id]));
    listeners.forEach((f) => f());
  };
  return (
    <ul className="mb-4 space-y-2" aria-label="Avisos">
      {visible.map((a) => (
        <li key={a.id} className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-sm ${UI[a.level].cls}`}>
          <span aria-hidden className={`mt-0.5 text-xs ${UI[a.level].ic}`}>{UI[a.level].icon}</span>
          <p className="min-w-0 flex-1">
            {a.text}
            {a.href && <> <Link href={a.href} className="text-accent hover:underline">{a.link ?? "Ver"}</Link></>}
          </p>
          <button type="button" onClick={() => dismiss(a.id)} className="-my-1 -mr-1 rounded px-2 py-1 text-muted hover:bg-foreground/10 hover:text-foreground"
            aria-label="Descartar aviso">✕</button>
        </li>
      ))}
    </ul>
  );
}
