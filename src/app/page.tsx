// Panel principal: la primera pantalla que ves al entrar.
import Link from "next/link";
import { NAV_ITEMS } from "@/lib/nav";
import { Icon } from "@/components/Icon";
import { Card, PageHeader, Stat } from "@/components/ui";
import { Today } from "@/components/Today";

export default function Home() {
  return (
    <>
      <PageHeader title="Panel" subtitle={<Today />} />

      {/* Indicadores clave. Por ahora vacíos: se llenan en las etapas 2 a 6. */}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Peso" value="—" unit="kg" hint="Se carga en la etapa 2" />
        <Stat label="Carga semanal" value="—" unit="min" hint="Llega con Strava (etapa 3)" />
        <Stat label="HRV" value="—" unit="ms" hint="Llega con Garmin (etapa 4)" />
        <Stat label="ACWR" value="—" hint="Se calcula en la etapa 6" />
      </div>

      <div className="mb-6 grid gap-3 lg:grid-cols-2">
        <Card title="Entrenamiento de hoy">
          <p className="text-sm text-muted">Todavía no hay rutinas cargadas. En la etapa 5 acá vas a ver qué te toca hoy.</p>
        </Card>
        <Card title="Próximo objetivo">
          <p className="text-sm text-muted">Todavía no hay objetivos. En la etapa 5 vas a poder crearlos con fecha.</p>
        </Card>
      </div>

      <h2 className="mb-3 text-sm font-medium text-muted">Secciones</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {NAV_ITEMS.filter((i) => i.href !== "/").map((item) => (
          <Link key={item.href} href={item.href}
            className="group flex items-start gap-3 rounded-xl border border-line bg-panel p-4 transition-colors hover:border-accent/50">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-white/5 text-accent">
              <Icon name={item.icon} />
            </span>
            <span>
              <span className="block font-medium group-hover:text-accent">{item.label}</span>
              <span className="block text-sm text-muted">{item.description}</span>
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}
