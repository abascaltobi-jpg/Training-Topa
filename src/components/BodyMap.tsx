"use client";
// Mapa del cuerpo (de frente y de espalda): cada músculo se pinta según cuántas series le diste.
// Escala de un solo color (de apagado a verde intenso): nada / poco / medio / mucho.
// Al pasar el mouse (o tocar) un músculo se ve su nombre y la cantidad de series.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { fmt } from "@/lib/format";
import { MUSCLE_ES } from "@/lib/gym";

const BASE = "var(--lvl-base)"; // partes del cuerpo que no son músculos medidos
const LEVELS = [
  { label: "Nada", color: "var(--lvl-0)" },
  { label: "Poco", color: "var(--lvl-1)" },
  { label: "Medio", color: "var(--lvl-2)" },
  { label: "Mucho", color: "var(--lvl-3)" },
];

type Region = { muscle: string; d: string };
const mirror = (d: string) => d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_, x, y) => `${120 - Number(x)} ${y}`);
const pair = (muscle: string, d: string): Region[] => [{ muscle, d }, { muscle, d: mirror(d) }];

// Silueta (cabeza, cuello, manos, cadera, rodillas, pies): igual de frente y de espalda
const SILHOUETTE = [
  "M60 5 C68 5 72 11 72 19 C72 27 67 32 60 32 C53 32 48 27 48 19 C48 11 52 5 60 5 Z",
  "M54 30 L66 30 L67 40 L53 40 Z",
  "M40 40 L80 40 Q83 76 76 112 L44 112 Q37 76 40 40 Z",
  "M44 110 L76 110 Q81 120 79 133 L41 133 Q39 120 44 110 Z",
  "M21 120 C21 117 29 117 29 120 L29 131 C29 134 21 134 21 131 Z", "M99 120 C99 117 91 117 91 120 L91 131 C91 134 99 134 99 131 Z",
  "M44 186 L56 186 L55 198 L45 198 Z", "M76 186 L64 186 L65 198 L75 198 Z",
  "M44 240 L54 240 L56 250 L40 250 Z", "M76 240 L66 240 L64 250 L80 250 Z",
];

const FRONT: Region[] = [
  ...pair("Shoulders", "M40 42 C30 41 24 48 25 59 L34 60 C36 53 38 48 41 46 Z"),
  ...pair("Chest", "M42 44 Q51 40 59 43 L59 64 Q49 68 42 62 Z"),
  { muscle: "Abdominals", d: "M47 68 L73 68 L72 106 Q60 113 48 106 Z" },
  ...pair("Biceps", "M25 61 Q21 73 24 87 L32 87 Q35 74 34 62 Z"),
  ...pair("Forearms", "M24 90 Q19 104 21 118 L29 118 Q33 104 32 90 Z"),
  ...pair("Quadriceps", "M42 133 Q37 160 44 185 L54 185 Q55 160 55 134 Z"),
  ...pair("Adductors", "M56 133 L59 133 L59 168 Q56 155 56 133 Z"),
  ...pair("Calves", "M44 200 Q41 218 45 238 L50 238 Q52 218 49 200 Z"),
];

const BACK: Region[] = [
  { muscle: "Trapezius", d: "M60 32 L74 42 L80 47 L60 72 L40 47 L46 42 Z" },
  ...pair("Shoulders", "M40 42 C30 41 24 48 25 59 L34 60 C36 53 38 48 41 46 Z"),
  ...pair("Lats", "M41 51 L57 74 L57 96 Q46 98 43 86 Q39 68 41 51 Z"),
  { muscle: "Lower Back", d: "M49 98 L71 98 L72 112 L48 112 Z" },
  ...pair("Triceps", "M25 61 Q21 73 24 87 L32 87 Q35 74 34 62 Z"),
  ...pair("Forearms", "M24 90 Q19 104 21 118 L29 118 Q33 104 32 90 Z"),
  ...pair("Glutes", "M43 114 Q41 133 59 134 L59 114 Z"),
  ...pair("Hamstrings", "M42 137 Q38 160 44 185 L58 185 Q59 160 58 137 Z"),
  ...pair("Calves", "M44 200 Q39 218 45 238 L54 238 Q57 218 54 200 Z"),
];

/** Los abductores (glúteo medio) se pintan junto con los glúteos. */
const regionValue = (values: Record<string, number>, muscle: string) =>
  (values[muscle] ?? 0) + (muscle === "Glutes" ? values.Abductors ?? 0 : 0);

export function BodyMap({ values, thresholds, caption, exercises = {}, selected, linkBase }: {
  /** Series por músculo (nombres en inglés, como en el catálogo). */
  values: Record<string, number>;
  /** Límites [poco→medio, medio→mucho] en series. */
  thresholds: [number, number];
  caption?: string;
  /** Ejercicios que trabajaron cada músculo, con sus series. */
  exercises?: Record<string, { name: string; sets: number }[]>;
  /** Modo filtro: el músculo elegido viene de la URL (?musculo=) y tocar otro navega a linkBase?musculo=… */
  selected?: string | null;
  linkBase?: string;
}) {
  const router = useRouter();
  const [own, setOwn] = useState<string | null>(null);
  const filter = linkBase !== undefined;
  const sel = filter ? selected ?? null : own;
  const setSel = (m: string | null) => {
    if (!filter) return setOwn(m);
    router.push(m ? `${linkBase}?musculo=${encodeURIComponent(m)}#musculos` : `${linkBase}#musculos`, { scroll: false });
  };
  // Los abductores se dibujan dentro de los glúteos
  const hit = (m: string) => sel === m || (sel === "Abductors" && m === "Glutes");
  const level = (v: number) => (v <= 0 ? 0 : v < thresholds[0] ? 1 : v < thresholds[1] ? 2 : 3);
  const n = (v: number) => fmt(v, v % 1 ? 1 : 0);

  const figure = (title: string, regions: Region[]) => (
    <figure className="flex flex-col items-center">
      <svg viewBox="0 0 120 255" className="h-64 w-auto md:h-72" role="img" aria-label={`Músculos trabajados, vista ${title.toLowerCase()}`}>
        {SILHOUETTE.map((d, i) => <path key={i} d={d} fill={BASE} />)}
        {regions.map((r, i) => {
          const v = regionValue(values, r.muscle);
          return (
            <path key={i} d={r.d} fill={LEVELS[level(v)].color}
              stroke={hit(r.muscle) ? "var(--foreground)" : "var(--panel)"} strokeWidth={hit(r.muscle) ? 2.4 : 1.2} strokeLinejoin="round"
              opacity={sel && !hit(r.muscle) ? 0.35 : 1}
              className="cursor-pointer outline-none transition-opacity hover:opacity-80 focus-visible:opacity-80"
              role="button" tabIndex={0} aria-pressed={sel === r.muscle} aria-label={MUSCLE_ES[r.muscle] ?? r.muscle}
              onClick={() => setSel(sel === r.muscle ? null : r.muscle)}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSel(sel === r.muscle ? null : r.muscle); } }}>
              <title>{`${MUSCLE_ES[r.muscle] ?? r.muscle}: ${n(v)} series (${LEVELS[level(v)].label.toLowerCase()})`}</title>
            </path>
          );
        })}
      </svg>
      <figcaption className="mt-1 text-xs text-muted">{title}</figcaption>
    </figure>
  );

  return (
    <div>
      <div className="flex justify-center gap-2 sm:gap-6">
        {figure("Frente", FRONT)}
        {figure("Espalda", BACK)}
      </div>
      <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted">
        {LEVELS.map((l, i) => (
          <span key={l.label} className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: l.color }} />
            {l.label}
            {i === 1 && ` (menos de ${thresholds[0]})`}
            {i === 2 && ` (${thresholds[0]} a ${thresholds[1] - 1})`}
            {i === 3 && ` (${thresholds[1]} o más)`}
          </span>
        ))}
      </div>
      {caption && <p className="mt-1 text-center text-xs text-muted">{caption}</p>}

      <div className="mt-3 min-h-[4.5rem] rounded-lg border border-line bg-background/40 px-4 py-3 text-sm" aria-live="polite">
        {sel ? (() => {
          const v = regionValue(values, sel);
          const list = [...(exercises[sel] ?? []), ...(sel === "Glutes" ? exercises.Abductors ?? [] : [])];
          return (
            <>
              <p>
                <span className="font-medium">{MUSCLE_ES[sel] ?? sel}</span>
                <span className="text-muted"> · {n(v)} series · {LEVELS[level(v)].label.toLowerCase()}</span>
              </p>
              {list.length > 0 ? (
                <p className="mt-1 text-xs text-muted">{list.map((e) => `${e.name} (${e.sets})`).join(" · ")}</p>
              ) : (
                <p className="mt-1 text-xs text-muted">Ningún ejercicio lo trabajó en este período.</p>
              )}
            </>
          );
        })() : (
          <p className="text-muted">{filter ? "Tocá un músculo (en el dibujo o en la lista) para filtrar toda la pantalla." : "Tocá un músculo para ver cuál es, cuántas series le diste y con qué ejercicios."}</p>
        )}
      </div>
    </div>
  );
}
