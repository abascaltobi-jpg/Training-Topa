// Informe semanal: lo más importante de una semana (lunes a domingo) y qué viene.
import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { addDays, fmt, shortDate, todayISO } from "@/lib/format";
import { weekStart } from "@/lib/training";
import { weeklyReport, type Note } from "@/lib/report";
import { Card, PageHeader } from "@/components/ui";
import { LEVEL_UI } from "@/components/RecoveryLight";
import { PrintButton } from "@/components/PrintButton";

export const metadata: Metadata = { title: "Informe semanal" };

const dm = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("es-AR", { day: "numeric", month: "short", timeZone: "UTC" }).replace(".", "");
const num = (n: number | null | undefined, d = 0) => (n == null ? "—" : fmt(n, d));

/** Comparación con la semana anterior: flecha + diferencia. `good` dice si subir es bueno. */
function Diff({ a, b, d = 0, unit = "", good }: { a: number | null; b: number | null; d?: number; unit?: string; good?: "up" | "down" }) {
  if (a == null || b == null) return null;
  const x = a - b;
  if (Math.abs(x) < 10 ** -d / 2) return <span className="text-xs text-muted">= igual</span>;
  const cls = !good ? "text-muted" : (x > 0) === (good === "up") ? "text-good" : "text-warn";
  return <span className={`text-xs tabular-nums ${cls}`}>{x > 0 ? "↑ +" : "↓ −"}{fmt(Math.abs(x), d)}{unit} vs anterior</span>;
}

function Row({ label, value, extra }: { label: string; value: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 py-1.5">
      <span className="text-sm text-muted">{label}</span>
      <span className="text-right"><span className="font-medium tabular-nums">{value}</span>{extra && <span className="ml-2">{extra}</span>}</span>
    </div>
  );
}

function Notes({ notes }: { notes: Note[] }) {
  return (
    <ul className="space-y-1.5 text-sm">
      {notes.map((n, i) => (
        <li key={i} className="flex gap-2"><span aria-hidden className={`mt-0.5 text-xs ${LEVEL_UI[n.level].text}`}>{LEVEL_UI[n.level].icon}</span><span>{n.text}</span></li>
      ))}
    </ul>
  );
}

export default async function InformePage(props: PageProps<"/informe">) {
  const sp = await props.searchParams;
  const supabase = await createClient();
  const today = todayISO();
  const thisWeek = weekStart(today);
  const asked = typeof sp.semana === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.semana) ? weekStart(sp.semana) : null;
  const start = asked && asked <= thisWeek ? asked : addDays(thisWeek, -7); // por defecto, la última semana completa
  const r = await weeklyReport(supabase, start, today);
  const t = r.entrenamiento, g = r.gimnasio, f = r.comida, b = r.cuerpo, rc = r.recuperacion;

  return (
    <>
      <PageHeader title="Informe semanal" subtitle={`Del ${dm(r.semana.desde)} al ${dm(r.semana.hasta)}${r.semana.enCurso ? " · semana en curso" : ""}${r.fase ? ` · ${r.fase}` : ""}`}
        action={<Link href="/informe/nutricionista" className="btn-ghost shrink-0 text-accent print:hidden">Para la nutricionista →</Link>} />
      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        <Link href={`/informe?semana=${addDays(start, -7)}`} className="btn-ghost" aria-label="Semana anterior">← Anterior</Link>
        {start < thisWeek && <Link href={`/informe?semana=${addDays(start, 7)}`} className="btn-ghost">Siguiente →</Link>}
        {start !== thisWeek && <Link href={`/informe?semana=${thisWeek}`} className="btn-ghost text-accent">Esta semana</Link>}
        <span className="ml-auto"><PrintButton /></span>
      </div>

      <Card title="Conclusiones" className="mb-3">
        {r.conclusiones.length ? <Notes notes={r.conclusiones} /> : <p className="text-sm text-muted">No hay datos suficientes esta semana.</p>}
      </Card>

      <div className="mb-3 grid gap-3 lg:grid-cols-2">
        <Card title="Cardio y carga">
          <div className="divide-y divide-line">
            <Row label="Sesiones de cardio" value={t.sesiones} />
            <Row label="Horas" value={num(t.horas, 1)} />
            <Row label="Km corriendo" value={num(t.kmCorriendo, 1)} extra={<Diff a={t.kmCorriendo} b={t.kmCorriendoAnterior} d={1} unit=" km" />} />
            <Row label="Carga" value={num(t.carga)} extra={<Diff a={t.carga} b={t.cargaAnterior} />} />
            <Row label="ACWR al cierre" value={t.zona ? <span className={LEVEL_UI[t.zona.level].text}>{num(t.acwr, 2)} {LEVEL_UI[t.zona.level].icon} {t.zona.label.toLowerCase()}</span> : "—"} />
            <Row label="Forma al cierre" value={t.formaZona ? <span className={LEVEL_UI[t.formaZona.level].text}>{Math.round(t.forma!) > 0 ? "+" : ""}{num(Math.round(t.forma!) || 0)} · {t.formaZona.label.toLowerCase()}</span> : "—"} />
          </div>
          {t.porDeporte.length > 0 && (
            <p className="mt-2 text-xs text-muted">{t.porDeporte.map((s) => `${s.deporte}: ${s.sesiones} (${fmt(s.horas, 1)} h${s.km >= 1 ? `, ${fmt(s.km, 1)} km` : ""})`).join(" · ")}</p>
          )}
          <Link href="/entrenamientos/carga" className="mt-2 inline-block text-xs text-accent hover:underline print:hidden">Ver carga en detalle</Link>
        </Card>

        <Card title="Gimnasio">
          <div className="divide-y divide-line">
            <Row label="Sesiones" value={g.planificadas ? `${g.sesiones} de ${g.planificadas}` : g.sesiones} />
            <Row label="Series totales" value={g.series} />
          </div>
          {g.rutinas.length > 0 && <p className="mt-1 text-xs text-muted">{g.rutinas.join(" · ")}</p>}
          <p className="mt-3 mb-1 text-xs text-muted">Series por grupo (10–20 es el rango recomendado)</p>
          <ul className="grid grid-cols-3 gap-x-3 gap-y-1 text-sm tabular-nums">
            {g.porGrupo.map((x) => {
              const lvl = x.series < 10 ? (x.series === 0 && x.zona === "pierna" ? "bad" : "warn") : x.series > 20 ? "bad" : "ok";
              return (
                <li key={x.grupo} className="flex justify-between gap-1">
                  <span className="truncate text-muted">{x.grupo}</span>
                  <span><span aria-hidden className={`mr-1 text-[10px] ${LEVEL_UI[lvl].text}`}>{LEVEL_UI[lvl].icon}</span>{fmt(x.series, x.series % 1 ? 1 : 0)}</span>
                </li>
              );
            })}
          </ul>
          {g.records.length > 0 && (
            <>
              <p className="mt-3 mb-1 text-xs text-muted">Récords (1RM estimado)</p>
              <ul className="space-y-0.5 text-sm">
                {g.records.map((x) => <li key={x.ejercicio}><span className="text-good">↑</span> {x.ejercicio}: {fmt(x.antes, 1)} → <b>{fmt(x.ahora, 1)} kg</b> <span className="text-xs text-muted">({x.serie})</span></li>)}
              </ul>
            </>
          )}
        </Card>

        <Card title="Alimentación">
          {f.diasCargados === 0 ? <p className="text-sm text-muted">No hay comidas cargadas esta semana.</p> : (
            <>
              <div className="divide-y divide-line">
                <Row label="Días con comidas cargadas" value={`${f.diasCargados} de ${f.diasSemana}`} />
                <Row label="Calorías por día" value={`${num(f.kcal)} / ${num(f.objetivo.kcal)}`} extra={<Diff a={f.kcal} b={f.kcalAnterior} />} />
                <Row label="Grasas por día" value={`${num(f.grasas)} / ${num(f.objetivo.grasas)} g`} />
                <Row label="Carbos por día" value={`${num(f.carbos)} / ${num(f.objetivo.carbos)} g`} />
                <Row label="Proteínas por día" value={`${num(f.proteinas)} / ${num(f.objetivo.proteinas)} g`} extra={<Diff a={f.proteinas} b={f.proteinasAnterior} unit=" g" good="up" />} />
                <Row label="Días con proteína en objetivo" value={`${f.diasProteinaOk} de ${f.diasCargados}`} />
                <Row label="Días con calorías en rango (±10 %)" value={`${f.diasKcalEnRango} de ${f.diasCargados}`} />
              </div>
              <p className="mt-1 text-xs text-muted">Promedios de los días con comidas cargadas.</p>
            </>
          )}
        </Card>

        <Card title="Cuerpo y recuperación">
          <div className="divide-y divide-line">
            <Row label="Peso promedio" value={b.promedio != null ? `${fmt(b.promedio)} kg` : "—"} extra={<Diff a={b.promedio} b={b.promedioAnterior} d={1} unit=" kg" good="down" />} />
            <Row label="Pesajes" value={b.pesajes} />
            {b.isak?.sumaPliegues != null && <Row label={`Suma de 6 pliegues (ISAK ${shortDate(b.isak.fecha)})`} value={`${fmt(b.isak.sumaPliegues)} mm`} />}
            <Row label="Sueño promedio" value={rc.sueno != null ? `${fmt(rc.sueno)} h` : "—"} extra={<Diff a={rc.sueno} b={rc.suenoAnterior} d={1} unit=" h" good="up" />} />
            <Row label="HRV promedio" value={rc.hrv != null ? `${fmt(rc.hrv, 0)} ms` : "—"} extra={<Diff a={rc.hrv} b={rc.hrvAnterior} unit=" ms" good="up" />} />
            <Row label="FC en reposo" value={rc.fcReposo != null ? `${fmt(rc.fcReposo, 0)} lpm` : "—"} extra={<Diff a={rc.fcReposo} b={rc.fcReposoAnterior} unit=" lpm" good="down" />} />
            <Row label="Body Battery al despertar" value={num(rc.bodyBattery)} />
          </div>
        </Card>
      </div>

      <Card title="La semana que viene">
        {r.proxima.fase && <p className="mb-2 text-sm">Fase: <b>{r.proxima.fase}</b></p>}
        <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
          {r.proxima.semanaTipo.map((d) => <li key={d.dia}><span className="mr-1.5 text-muted">{d.dia}</span>{d.que}</li>)}
        </ul>
        {r.proxima.objetivos.length > 0 && (
          <p className="mt-3 text-sm">{r.proxima.objetivos.map((o) => `${o.objetivo}: ${dm(o.fecha)} (faltan ${o.faltan} días)`).join(" · ")}</p>
        )}
      </Card>
    </>
  );
}
