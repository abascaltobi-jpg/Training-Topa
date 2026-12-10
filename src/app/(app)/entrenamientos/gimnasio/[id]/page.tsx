// Detalle de una sesión de gimnasio: ejercicios, series y récords logrados ese día.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { fmt, longDate } from "@/lib/format";
import { MUSCLE_ES, UNKNOWN, e1rm, e1rmAny, loadGym, setsByMuscle, exercisesByMuscle, type GymSet } from "@/lib/gym";
import { BodyMap } from "@/components/BodyMap";
import { fmtDuration } from "@/lib/training";
import { Card, PageHeader, Stat } from "@/components/ui";
import { ActionForm, SelectField } from "@/components/forms";
import { loadPlan, routineFor } from "@/lib/plan";
import { setSessionRoutine } from "../../../actions";

export const metadata: Metadata = { title: "Sesión de gimnasio" };

const kg = (n: number | null) => (n === null ? "—" : fmt(n, n % 1 ? 1 : 0));

export default async function SesionPage(props: PageProps<"/entrenamientos/gimnasio/[id]">) {
  const { id } = await props.params;
  const supabase = await createClient();
  const [{ sessions, catalog }, plan] = await Promise.all([loadGym(supabase), loadPlan(supabase)]);
  const s = sessions.find((x) => String(x.id) === id);
  if (!s) notFound();
  const assigned = routineFor(s, plan.routines);

  // Ejercicios en el orden en que aparecieron en la sesión
  const groups = new Map<string, GymSet[]>();
  for (const set of s.sets) groups.set(set.exercise, [...(groups.get(set.exercise) ?? []), set]);

  // Récord: el mejor 1RM estimado de ese ejercicio en esta sesión supera a todas las sesiones anteriores
  const earlier = sessions.filter((x) => x.reviewed && (x.date < s.date || (x.date === s.date && x.time < s.time)));
  const bestBefore = (name: string) =>
    Math.max(0, ...earlier.flatMap((x) => x.sets.filter((y) => y.exercise === name).map((y) => e1rm(y.weight, y.reps) ?? 0)));

  return (
    <>
      <PageHeader title={s.name} subtitle={<>
        <span className="capitalize">{longDate(s.date)}</span> · {s.time} h ·{" "}
        <Link href="/entrenamientos/gimnasio" className="text-accent hover:underline">volver a Gimnasio</Link>
      </>} />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Series" value={String(s.sets.length)} />
        <Stat label="Repeticiones" value={String(s.sets.reduce((n, x) => n + (x.reps ?? 0), 0))} />
        <Stat label="Volumen" value={fmt(s.volume, 0)} unit="kg" hint="Kilos × repeticiones" />
        <Stat label="Duración" value={fmtDuration(s.durationS)} hint={s.avgHr ? `FC media ${s.avgHr} lpm` : undefined} />
      </div>

      {plan.routines.length > 0 && (
        <Card title="Rutina" className="mb-6">
          <p className="mb-3 text-sm text-muted">
            {assigned ? <>Esta sesión fue <Link href={`/entrenamientos/rutinas/${assigned.routine.id}`} className="font-medium text-foreground hover:text-accent">{assigned.routine.name}</Link>
              {assigned.auto ? " (reconocida sola porque comparte la mayoría de los ejercicios)." : " (elegida por vos)."}</>
              : "No se reconoció ninguna rutina: los ejercicios no se parecen lo suficiente a ninguna."}
          </p>
          <ActionForm action={setSessionRoutine} resetOnSuccess={false} submitLabel="Cambiar">
            <input type="hidden" name="session_id" value={s.id} />
            <SelectField name="routine_id" label="¿Qué rutina fue?" className="max-w-xs" defaultValue={s.routineId ?? ""}
              options={[{ value: "", label: "Que la reconozca sola" }, ...plan.routines.map((r) => ({ value: r.id, label: r.name }))]} />
          </ActionForm>
        </Card>
      )}

      <Card title="Músculos trabajados en esta sesión" className="mb-6">
        {(() => {
          const m = setsByMuscle([s], catalog);
          return <BodyMap values={m.byMuscle} exercises={exercisesByMuscle([s], catalog)} thresholds={[3, 6]}
            caption={m.unknown ? `${m.unknown} series sin identificar no se cuentan.` : undefined} />;
        })()}
      </Card>

      <div className="grid gap-3 lg:grid-cols-2">
        {[...groups.entries()].map(([name, sets]) => {
          const best = Math.max(0, ...sets.map((x) => e1rm(x.weight, x.reps) ?? 0));
          const prev = bestBefore(name);
          const isPR = s.reviewed && name !== UNKNOWN && !catalog.repsOnly(name) && best > 0 && prev > 0 && best > prev + 0.05;
          const vol = sets.reduce((n, x) => n + (x.weight ?? 0) * (x.reps ?? 0), 0);
          return (
            <Card key={name}>
              <div className="mb-3 flex items-start justify-between gap-3">
                <div>
                  {name === UNKNOWN ? (
                    <h2 className="font-medium text-muted">Sin identificar</h2>
                  ) : (
                    <Link href={`/entrenamientos/gimnasio/ejercicio?nombre=${encodeURIComponent(name)}`} className="font-medium hover:text-accent">
                      {catalog.label(name)}
                    </Link>
                  )}
                  <p className="text-xs text-muted">{catalog.muscles(name, sets[0].category).map((m) => MUSCLE_ES[m] ?? m).join(", ") || <>Sin mapear · <Link href="/ajustes" className="text-accent hover:underline">completar</Link></>}</p>
                </div>
                {isPR && <span className="shrink-0 rounded-full bg-accent/15 px-2.5 py-1 text-xs font-medium text-accent">Récord de 1RM</span>}
              </div>
              <table className="w-full text-sm tabular-nums">
                <thead className="text-left text-xs text-muted">
                  <tr>
                    <th className="py-1 pr-3 font-normal">Serie</th>
                    <th className="py-1 pr-3 text-right font-normal">Kg</th>
                    <th className="py-1 pr-3 text-right font-normal">Reps</th>
                    <th className="py-1 pr-3 text-right font-normal">1RM est.</th>
                    <th className="py-1 text-right font-normal">Tiempo</th>
                  </tr>
                </thead>
                <tbody>
                  {sets.map((x, i) => {
                    const e = e1rm(x.weight, x.reps);
                    const ea = !e ? e1rmAny(x.weight, x.reps) : null;
                    return (
                      <tr key={x.index} className={`border-t border-line ${x.warmup ? "text-muted" : ""}`}>
                        <td className="py-1.5 pr-3 text-muted">{i + 1}{x.warmup && <span className="ml-1.5 rounded bg-foreground/5 px-1.5 py-0.5 text-[10px]" title="Menos del 60 % del peso más alto: no suma al volumen">calentamiento</span>}</td>
                        <td className="py-1.5 pr-3 text-right">{x.weight ? kg(x.weight) : x.weight === 0 ? "Peso corporal" : "—"}</td>
                        <td className="py-1.5 pr-3 text-right">{x.reps || "—"}</td>
                        <td className={`py-1.5 pr-3 text-right ${isPR && e === best ? "text-accent" : ""}`}>{e ? fmt(e, 1) : ea ? <span title="Más de 12 repeticiones: aproximado">{fmt(ea.value, 1)} <span className="text-[10px] text-muted">aprox</span></span> : "—"}</td>
                        <td className="py-1.5 text-right text-muted">{x.duration ? `${Math.round(x.duration)} s` : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {vol > 0 && <p className="mt-2 text-right text-xs text-muted">Volumen del ejercicio: {fmt(vol, 0)} kg</p>}
            </Card>
          );
        })}
      </div>

      <p className="mt-4 text-xs text-muted">
        Series tomadas de {s.source === "strava" ? "Strava (con los nombres que corregiste a mano)" : "Garmin Connect"}.
        {!s.reviewed && " Los nombres de esta sesión los adivinó el reloj y pueden estar mal: no cuentan para los récords."}
        {s.stravaId && <> <a href={`https://www.strava.com/activities/${s.stravaId}`} target="_blank" rel="noopener noreferrer" className="font-medium text-[#FC5200] hover:underline">Ver en Strava</a></>}
      </p>
    </>
  );
}
