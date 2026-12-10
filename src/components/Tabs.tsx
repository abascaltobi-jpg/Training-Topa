import Link from "next/link";
import { LinkPending } from "./LinkPending";

/** Pestañas simples (links). `active` es el href de la pestaña actual. */
export function Tabs({ items, active, sub = false }: { items: { href: string; label: string }[]; active: string; sub?: boolean }) {
  if (sub) {
    // Sub-pestañas (dentro de una pestaña): botones chicos
    return (
      <nav className="-mt-3 mb-6 inline-flex rounded-lg border border-line p-0.5 text-sm">
        {items.map((i) => (
          <Link key={i.href} href={i.href}
            className={`rounded-md px-3 py-1 ${i.href === active ? "bg-foreground/10 font-medium" : "text-muted hover:text-foreground"}`}>
            {i.label}
          <LinkPending /></Link>
        ))}
      </nav>
    );
  }
  return (
    <nav className="mb-6 flex gap-1 border-b border-line">
      {items.map((i) => (
        <Link key={i.href} href={i.href}
          className={`-mb-px border-b-2 px-3 py-2 text-sm ${i.href === active ? "border-accent text-foreground" : "border-transparent text-muted hover:text-foreground"}`}>
          {i.label}
        <LinkPending /></Link>
      ))}
    </nav>
  );
}

export const CUERPO_TABS = [
  { href: "/cuerpo", label: "Balanza" },
  { href: "/cuerpo/antropometria", label: "ISAK" },
  { href: "/cuerpo/recuperacion", label: "Recuperación" },
  { href: "/cuerpo/actividad", label: "Actividad" },
  { href: "/cuerpo/fotos", label: "Fotos" },
];

// Fuerza y Cardio nunca se mezclan. Carga es el análisis que suma los dos (riesgo de lesión).
export const ENTRENAMIENTOS_TABS = [
  { href: "/entrenamientos/gimnasio", label: "Fuerza" },
  { href: "/entrenamientos/cardio", label: "Cardio" },
  { href: "/entrenamientos/carga", label: "Carga" },
];
export const FUERZA_TABS = [
  { href: "/entrenamientos/gimnasio", label: "Sesiones y volumen" },
  { href: "/entrenamientos/rutinas", label: "Rutinas" },
];

export const ALIMENTACION_TABS = [
  { href: "/alimentacion", label: "Diario" },
  { href: "/alimentacion/objetivos", label: "Objetivos" },
];

/** Selector de rango de tiempo para los gráficos. */
export function RangePicker({ base, current, options }: { base: string; current: number; options: number[] }) {
  return (
    <div className="flex gap-1 text-xs">
      {options.map((d) => (
        <Link key={d} href={`${base}?dias=${d}`}
          className={`rounded-md px-2 py-1 ${d === current ? "bg-accent/15 text-accent" : "text-muted hover:bg-foreground/5"}`}>
          {d >= 365 ? "1 año" : `${d} días`}
        <LinkPending /></Link>
      ))}
    </div>
  );
}
