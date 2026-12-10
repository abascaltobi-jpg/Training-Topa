// Piezas visuales reutilizables: encabezado de página, tarjetas y estados vacíos.
import type { ReactNode } from "react";
import Link from "next/link";

export function PageHeader({ title, subtitle, action }: { title: string; subtitle: ReactNode; action?: ReactNode }) {
  return (
    <header className="mb-6 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{title}</h1>
        <p className="mt-1 text-sm text-muted">{subtitle}</p>
      </div>
      {action}
    </header>
  );
}

export function Card({ title, children, className = "", href, hrefLabel = "Ver detalle" }: {
  title?: string; children: ReactNode; className?: string; href?: string; hrefLabel?: string;
}) {
  return (
    <section className={`rounded-xl border border-line bg-panel p-5 ${className}`}>
      {title && (
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 className="text-sm font-medium text-muted">{title}</h2>
          {href && <Link href={href} className="shrink-0 text-xs text-accent hover:underline print:hidden">{hrefLabel} →</Link>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, unit, hint }: { label: string; value: string; unit?: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-line bg-panel p-4">
      <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums">
        {value}
        {unit && <span className="ml-1 text-sm font-normal text-muted">{unit}</span>}
      </p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

/** Lo que se muestra mientras una sección todavía no tiene datos o no está construida. */
export function ComingSoon({ stage, items }: { stage: string; items: string[] }) {
  return (
    <Card>
      <p className="mb-3 inline-block rounded-full bg-accent/15 px-3 py-1 text-xs font-medium text-accent">{stage}</p>
      <p className="mb-3 text-sm text-muted">Esto es lo que va a tener esta sección:</p>
      <ul className="space-y-2 text-sm">
        {items.map((i) => (
          <li key={i} className="flex gap-2">
            <span className="text-accent">•</span>
            {i}
          </li>
        ))}
      </ul>
    </Card>
  );
}
