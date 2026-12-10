"use client";
// Comparador de fotos: elegís "antes" y "después" (misma pose) y deslizás la línea para ver una u otra.
import { useState } from "react";

export type Photo = { id: string; date: string; pose: string; url: string };
const POSES = [{ v: "frente", l: "Frente" }, { v: "perfil", l: "Perfil" }, { v: "espalda", l: "Espalda" }];
const fd = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("es-AR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function PhotoCompare({ photos }: { photos: Photo[] }) {
  const poses = POSES.filter((p) => photos.some((x) => x.pose === p.v));
  const [pose, setPose] = useState(poses[0]?.v ?? "frente");
  const list = photos.filter((p) => p.pose === pose).sort((a, b) => a.date.localeCompare(b.date));
  const [aId, setA] = useState<string | null>(null);
  const [bId, setB] = useState<string | null>(null);
  const [pos, setPos] = useState(50);
  const a = list.find((p) => p.id === aId) ?? list[0];
  const b = list.find((p) => p.id === bId) ?? list.at(-1);
  if (list.length < 2 || !a || !b) {
    return <p className="rounded-lg border border-dashed border-line px-3 py-8 text-center text-sm text-muted">Con 2 fotos de la misma pose vas a poder compararlas acá.</p>;
  }
  const pick = (v: string, set: (s: string) => void) => (
    <select className="input" value={v} onChange={(e) => set(e.target.value)}>
      {list.map((p) => <option key={p.id} value={p.id}>{fd(p.date)}</option>)}
    </select>
  );
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-1 text-sm" role="group" aria-label="Pose">
        {poses.map((p) => (
          <button key={p.v} type="button" onClick={() => { setPose(p.v); setA(null); setB(null); }} aria-pressed={pose === p.v}
            className={`rounded-full px-3 py-1 ${pose === p.v ? "bg-foreground/10 font-medium" : "text-muted hover:bg-foreground/5"}`}>{p.l}</button>
        ))}
      </div>
      <div className="mb-3 grid grid-cols-2 gap-3 text-xs text-muted">
        <label>Antes{pick(a.id, setA)}</label>
        <label>Después{pick(b.id, setB)}</label>
      </div>
      <div className="relative mx-auto aspect-[3/4] max-w-md select-none overflow-hidden rounded-lg bg-foreground/5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={b.url} alt={`Después, ${fd(b.date)}`} className="absolute inset-0 h-full w-full object-contain" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={a.url} alt={`Antes, ${fd(a.date)}`} className="absolute inset-0 h-full w-full object-contain" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }} />
        <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow" style={{ left: `${pos}%` }} />
        <span className="absolute left-2 top-2 rounded bg-black/60 px-2 py-0.5 text-xs text-white">Antes · {fd(a.date)}</span>
        <span className="absolute right-2 top-2 rounded bg-black/60 px-2 py-0.5 text-xs text-white">Después · {fd(b.date)}</span>
        <input type="range" min={0} max={100} value={pos} onChange={(e) => setPos(Number(e.target.value))} aria-label="Deslizá para comparar"
          className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0" />
      </div>
      <p className="mt-2 text-center text-xs text-muted">Deslizá sobre la foto para pasar de una a otra.</p>
    </div>
  );
}
