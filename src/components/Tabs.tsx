import Link from "next/link";
import { LinkPending } from "./LinkPending";

/** Pestañas simples (links). `active` es el href de la pestaña actual. */
export function Tabs({ items, active }: { items: { href: string; label: string }[]; active: string }) {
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
  { href: "/cuerpo/fotos", label: "Fotos" },
];

export const ENTRENAMIENTOS_TABS = [
  { href: "/entrenamientos", label: "Resumen" },
  { href: "/entrenamientos/gimnasio", label: "Gimnasio" },
  { href: "/entrenamientos/rutinas", label: "Rutinas" },
  { href: "/entrenamientos/carga", label: "Carga" },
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
