// Progresión de un ejercicio: 1RM estimado (o repeticiones si es con peso corporal), volumen e historial.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { addDays, fmt, fmtDelta, shortDate, todayISO } from "@/lib/format";
import { MUSCLE_ES, exerciseHistory, loadGym, summarizeExercises } from "@/lib/gym";
import { TrendChart } from "@/components/TrendChart";
import { Card, PageHeader, Stat } from "@/components/ui";

export const metadata: Metadata = { title: "Progresión de ejercicio" };

const kg = (n: number) => fmt(n, n % 1 ? 1 : 0);

export default async function EjercicioPage(props: PageProps<"/entrenamientos/gimnasio/ejercicio">) {
  const sp = await props.searchParams;
  const name = typeof sp.nombre === "string" ? sp.nombre : "";
  const supabase = await createClient();
  const today = todayISO();
  const { sessions, catalog } = await loadGym(supabase);

  const h = exerciseHistory(sessions, name);
  if (!name || !h.length) notFound();
  const sum = summarizeExercises(sessions, addDays(today, -28), catalog).find((e) => e.name === name)!;
  const bw = sum.bodyweight;

  // Comparación: mejor 1RM de las últimas 4 semanas contra las 4 anteriores
  const best = (from: string, to: string) => {
    const v = h.filter((x) => x.date > from && x.date <= to).map((x) => (bw ? x.maxReps : x.e1rm ?? 0));
    return v.length ? Math.max(...v) : null;
  };
  const recent = best(addDays(today, -28), today);
  const previous = best(addDays(today, -56), addDays(today, -28));

  return (
    <>
      <PageHeader title={catalog.label(name)} subtitle={<>
        {catalog.muscles(name).map((m) => MUSCLE_ES[m] ?? m).join(", ") || "Grupo muscular sin definir"} ·{" "}
        <Link href="/entrenamientos/gimnasio" className="text-accent hover:underline">volver a Gimnasio</Link>
      </>} />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {bw ? (
          <Stat label="Récord de repeticiones" value={String(sum.bestReps ?? "—")} unit="reps" hint="En una sola serie, con peso corporal" />
        ) : (
          <>
            <Stat label="1RM estimado (récord)" value={fmt(sum.bestE1rm, 1)} unit="kg" hint={sum.bestE1rmDate ? `El ${shortDate(sum.bestE1rmDate)}` : undefined} />
            <Stat label="Mayor peso" value={sum.bestWeight ? kg(sum.bestWeight) : "—"} unit="kg" hint={sum.bestWeightDate ? `× ${sum.bestWeightReps} reps, el ${shortDate(sum.bestWeightDate)}` : undefined} />
          </>
        )}
        <Stat label={bw ? "Mejor serie, últimas 4 sem." : "1RM últimas 4 semanas"} value={recent ? fmt(recent, bw ? 0 : 1) : "—"} unit={bw ? "reps" : "kg"}
          hint={recent && previous ? `vs. 4 semanas anteriores: ${fmtDelta(recent - previous, bw ? 0 : 1)}` : "Sin datos para comparar"} />
        <Stat label="Sesiones" value={String(sum.sessions)} hint={`${sum.sets} series en total · última ${shortDate(sum.lastDate)}`} />
      </div>

      <div className="mb-6 grid gap-3 lg:grid-cols-2">
        <Card title={bw ? "Máximo de repeticiones por sesión" : "1RM estimado por sesión (kg)"}>
          <TrendChart
            data={h.filter((x) => (bw ? x.maxReps : x.e1rm)).map((x) => ({ date: x.date, value: bw ? x.maxReps : Math.round((x.e1rm ?? 0) * 10) / 10 }))}
            unit={bw ? "reps" : "kg"} decimals={bw ? 0 : 1} height={220} />
        </Card>
        <Card title={bw ? "Repeticiones totales por sesión" : "Volumen por sesión (kg × reps)"}>
          <TrendChart data={h.map((x) => ({ date: x.date, value: bw ? x.reps : Math.round(x.volume) }))}
            unit={bw ? "reps" : "kg"} decimals={0} kind="bar" height={220} />
        </Card>
      </div>

      <Card title="Historial">
        <div className="overflow-x-auto">
          <table className="w-full whitespace-nowrap text-sm tabular-nums">
            <thead className="text-left text-xs text-muted">
              <tr>
                <th className="py-2 pr-4 font-normal">Fecha</th>
                <th className="py-2 pr-4 font-normal">Series (kg × reps)</th>
                <th className="py-2 pr-4 text-right font-normal">{bw ? "Reps totales" : "Volumen"}</th>
                <th className="py-2 text-right font-normal">{bw ? "Mejor serie" : "1RM est."}</th>
              </tr>
            </thead>
            <tbody>
              {[...h].reverse().map((x) => (
                <tr key={x.sessionId} className="border-t border-line">
                  <td className="py-2 pr-4">
                    <Link href={`/entrenamientos/gimnasio/${x.sessionId}`} className="hover:text-accent">{shortDate(x.date)}</Link>
                  </td>
                  <td className="py-2 pr-4 text-muted">
                    {x.sets.map((s) => (bw || !s.weight ? `${s.reps ?? "—"}` : `${kg(s.weight)}×${s.reps ?? "—"}`)).join(" · ")}
                  </td>
                  <td className="py-2 pr-4 text-right">{bw ? x.reps : `${fmt(x.volume, 0)} kg`}</td>
                  <td className="py-2 text-right">{bw ? `${x.maxReps} reps` : x.e1rm ? `${fmt(x.e1rm, 1)} kg` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
