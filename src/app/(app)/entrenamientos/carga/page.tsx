// Entrenamientos → Carga: ACWR (carga aguda vs crónica) y estado físico / fatiga / forma.
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { addDays, fmt, todayISO } from "@/lib/format";
import { acwrZone, formZone, loadActivities, loadSeries } from "@/lib/load";
import { sportLabel, weekStart } from "@/lib/training";
import { ENTRENAMIENTOS_TABS, RangePicker, Tabs } from "@/components/Tabs";
import { Card, PageHeader, Stat } from "@/components/ui";
import { AcwrChart, FitnessChart, FormChart } from "@/components/LoadCharts";
import { LEVEL_UI } from "@/components/RecoveryLight";

export const metadata: Metadata = { title: "Carga de entrenamiento" };
const RANGES = [90, 180, 365];

export default async function CargaPage(props: PageProps<"/entrenamientos/carga">) {
  const sp = await props.searchParams;
  const range = RANGES.includes(Number(sp.dias)) ? Number(sp.dias) : 90;
  const supabase = await createClient();
  const today = todayISO();
  const acts = await loadActivities(supabase);
  const all = loadSeries(acts, today);
  const days = all.filter((d) => d.date > addDays(today, -range));
  const now = all.at(-1);
  const zone = acwrZone(now?.acwr ?? null);
  const form = now ? formZone(now.tsb, now.ctl) : null;

  // Últimas 8 semanas
  const weeks = Array.from({ length: 8 }, (_, i) => addDays(weekStart(today), -7 * i)).map((start) => {
    const end = addDays(start, 6);
    const wa = acts.filter((a) => a.date >= start && a.date <= end);
    const bySport = new Map<string, number>();
    for (const a of wa) bySport.set(a.sport, (bySport.get(a.sport) ?? 0) + a.load);
    const last = all.find((d) => d.date === (end > today ? today : end));
    return {
      start, n: wa.length, load: wa.reduce((s, a) => s + a.load, 0), hours: wa.reduce((s, a) => s + a.minutes, 0) / 60,
      km: wa.filter((a) => /Run/.test(a.sport)).reduce((s, a) => s + a.km, 0), acwr: last?.acwr ?? null,
      sports: [...bySport].sort((a, b) => b[1] - a[1]).map(([s, l]) => `${sportLabel(s)} ${fmt(l, 0)}`).join(" · "),
    };
  });
  const estimated = acts.filter((a) => a.estimated && a.date > addDays(today, -range)).length;

  return (
    <>
      <PageHeader title="Entrenamientos" subtitle="Carga de entrenamiento: cuánto entrenás y cómo lo está bancando el cuerpo" />
      <Tabs items={ENTRENAMIENTOS_TABS} active="/entrenamientos/carga" />

      {!now ? (
        <Card><p className="text-sm text-muted">Todavía no hay actividades de Strava para calcular la carga.</p></Card>
      ) : (
        <>
          <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="ACWR" value={now.acwr != null ? fmt(now.acwr, 2) : "—"} hint={zone ? `${LEVEL_UI[zone.level].icon} ${zone.label}` : "Faltan 4 semanas de datos"} />
            <Stat label="Carga 7 días" value={fmt(now.acute, 0)} hint={now.chronic != null ? `Tu semana típica: ${fmt(now.chronic, 0)}` : undefined} />
            <Stat label="Estado físico" value={fmt(now.ctl, 0)} hint={`Fatiga: ${fmt(now.atl, 0)}`} />
            <Stat label="Forma" value={`${Math.round(now.tsb) > 0 ? "+" : ""}${fmt(Math.round(now.tsb) || 0, 0)}`} hint={form ? `${LEVEL_UI[form.level].icon} ${form.label}` : undefined} />
          </div>

          {(zone || form) && (
            <Card className="mb-6">
              <ul className="space-y-2 text-sm">
                {zone && <li><span className={LEVEL_UI[zone.level].text}>{LEVEL_UI[zone.level].icon} ACWR {fmt(now.acwr, 2)} · {zone.label}.</span> {zone.text}</li>}
                {form && <li><span className={LEVEL_UI[form.level].text}>{LEVEL_UI[form.level].icon} Forma: {form.label}.</span> {form.text}</li>}
              </ul>
            </Card>
          )}

          <div className="mb-3 flex justify-end"><RangePicker base="/entrenamientos/carga" current={range} options={RANGES} /></div>
          <div className="mb-6 grid gap-3 lg:grid-cols-2">
            <Card title="ACWR: carga de la semana vs tu costumbre">
              <AcwrChart days={days} />
              <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-4 rounded-sm bg-st-ok/20" />0,8–1,3 punto justo</span>
                <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-4 rounded-sm bg-st-low/25" />1,3–1,5 subida fuerte</span>
                <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-4 rounded-sm bg-st-high/20" />más de 1,5: riesgo</span>
              </p>
            </Card>
            <Card title="Estado físico y fatiga">
              <FitnessChart days={days} />
            </Card>
          </div>
          <Card title="Forma (estado físico − fatiga)" className="mb-6">
            <FormChart days={days} />
            <p className="mt-1 text-xs text-muted">Arriba de 0: fresco. Abajo de 0: cargado (normal mientras entrenás). En rojo: fatiga muy alta.</p>
          </Card>

          <Card title="Últimas 8 semanas" className="mb-6">
            <div className="overflow-x-auto">
              <table className="w-full text-sm tabular-nums">
                <thead className="text-left text-xs text-muted">
                  <tr><th className="py-1 pr-3 font-normal">Semana</th><th className="pr-3 text-right font-normal">Carga</th><th className="pr-3 text-right font-normal">Horas</th><th className="pr-3 text-right font-normal">Km corriendo</th><th className="pr-3 text-right font-normal">ACWR</th><th className="font-normal">Por deporte</th></tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {weeks.map((w) => {
                    const z = acwrZone(w.acwr);
                    return (
                      <tr key={w.start}>
                        <td className="whitespace-nowrap py-1.5 pr-3">{w.start === weekStart(today) ? "Esta" : `${Number(w.start.slice(8))}/${Number(w.start.slice(5, 7))}`}</td>
                        <td className="pr-3 text-right font-medium">{fmt(w.load, 0)}</td>
                        <td className="pr-3 text-right">{fmt(w.hours, 1)}</td>
                        <td className="pr-3 text-right">{fmt(w.km, 1)}</td>
                        <td className={`whitespace-nowrap pr-3 text-right ${z ? LEVEL_UI[z.level].text : "text-muted"}`}>{w.acwr != null ? `${fmt(w.acwr, 2)} ${z ? LEVEL_UI[z.level].icon : ""}` : "—"}</td>
                        <td className="text-xs text-muted">{w.sports || "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          <Card title="Cómo se calcula">
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
              <li><b className="text-foreground">Carga</b> de cada actividad: el &quot;Esfuerzo relativo&quot; de Strava, que sale del pulso.{estimated > 0 && ` ${estimated} actividad${estimated > 1 ? "es" : ""} de este período no lo tenía${estimated > 1 ? "n" : ""}: se estimó con la duración y tu promedio en ese deporte.`}</li>
              <li>En el <b className="text-foreground">gimnasio</b> el pulso sube poco, así que su carga sale baja aunque la sesión sea dura. Para la fuerza mirá las series por músculo y la progresión.</li>
              <li><b className="text-foreground">ACWR</b> = carga de los últimos 7 días ÷ tu promedio semanal de las últimas 4 semanas. Entre 0,8 y 1,3 es el punto justo; arriba de 1,5 sube el riesgo de lesión.</li>
              <li><b className="text-foreground">Estado físico</b> = promedio de carga de ~6 semanas (lo que construiste). <b className="text-foreground">Fatiga</b> = promedio de ~1 semana (lo que te pesa ahora). <b className="text-foreground">Forma</b> = la diferencia.</li>
            </ul>
          </Card>
        </>
      )}
    </>
  );
}
