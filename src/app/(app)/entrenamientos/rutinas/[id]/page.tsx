// Una rutina: sus ejercicios, lo que hiciste la última vez y lo que te toca ahora según la fase.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { fmt, shortDate, todayISO } from "@/lib/format";
import { MUSCLE_ES, loadGym } from "@/lib/gym";
import { PHASE_KINDS, exerciseLabel, loadPlan, phaseOn, routineFor, scheme, suggest, type RoutineExercise } from "@/lib/plan";
import { WEEKDAYS } from "@/lib/types";
import {
  addRoutineExercise, deleteRoutine, deleteRoutineExercise, moveRoutineExercise, updateRoutine, updateRoutineExercise,
} from "../../../actions";
import { ActionForm, DeleteButton, Field, SelectField } from "@/components/forms";
import { PhaseBanner } from "@/components/PlanBits";
import { Card, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Rutina" };

const kgFmt = (n: number) => fmt(n, Number.isInteger(n) ? 0 : 1);

/** Campos del esquema de un ejercicio (para agregar y para editar). */
function ExerciseFields({ e, options }: { e?: RoutineExercise; options: { value: string; label: string }[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
      <SelectField name="exercise" label="Ejercicio" className="col-span-2 sm:col-span-3"
        defaultValue={e?.exercise ?? ""} options={[{ value: "", label: "— Elegí de la lista —" }, ...options]} />
      <Field name="label" label="Nombre propio (opcional)" type="text" className="col-span-2 sm:col-span-3"
        defaultValue={e?.label ?? ""} placeholder="Si no está en la lista, o lo llamás distinto" />
      <Field name="sets" label="Series" defaultValue={e?.sets?.toString()} placeholder="3" />
      <Field name="reps_min" label="Reps mín." defaultValue={e?.repsMin?.toString()} placeholder="8" />
      <Field name="reps_max" label="Reps máx." defaultValue={e?.repsMax?.toString()} placeholder="12" />
      <Field name="target" label="Peso ref." unit="kg" defaultValue={e?.target != null ? kgFmt(e.target) : undefined} />
      <Field name="notes" label="Notas" type="text" className="col-span-2" defaultValue={e?.notes ?? ""} placeholder="Ej. peso por mancuerna" />
    </div>
  );
}

export default async function RutinaPage(props: PageProps<"/entrenamientos/rutinas/[id]">) {
  const { id } = await props.params;
  const supabase = await createClient();
  const today = todayISO();
  const [plan, { sessions, catalog }] = await Promise.all([loadPlan(supabase), loadGym(supabase)]);
  const r = plan.routines.find((x) => x.id === id);
  if (!r) notFound();

  const phase = phaseOn(plan.phases, today);
  const kind = phase?.kind ?? "progresion";
  const options = catalog.options();
  const done = sessions.map((s) => ({ s, a: routineFor(s, plan.routines) })).filter((x) => x.a?.routine.id === r.id);
  const days = WEEKDAYS.filter((d) => plan.week[d.weekday]?.routineId === r.id).map((d) => d.label.toLowerCase());

  return (
    <>
      <PageHeader title={r.name} subtitle={<>
        {r.notes && <>{r.notes} · </>}
        {days.length ? `Toca el ${days.join(" y el ")}` : "Sin día asignado"} ·{" "}
        <Link href="/entrenamientos/rutinas" className="text-accent hover:underline">volver a Rutinas</Link>
      </>} />
      <PhaseBanner phases={plan.phases} today={today} className="mb-6" />

      <Card title={`Lo que te toca la próxima vez · ${PHASE_KINDS[kind].label}`} className="mb-6">
        {r.exercises.length === 0 ? (
          <p className="text-sm text-muted">Esta rutina no tiene ejercicios. Agregalos abajo.</p>
        ) : (
          <ol className="divide-y divide-line">
            {r.exercises.map((e, i) => {
              const sug = suggest(e, sessions, catalog, kind, today);
              const muscles = e.exercise ? catalog.muscles(e.exercise).map((m) => MUSCLE_ES[m] ?? m).join(", ") : "";
              return (
                <li key={e.id} className="grid gap-x-6 gap-y-2 py-3 first:pt-0 last:pb-0 md:grid-cols-[minmax(0,16rem)_1fr]">
                  <div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-xs tabular-nums text-muted">{i + 1}.</span>
                      {e.exercise ? (
                        <Link href={`/entrenamientos/gimnasio/ejercicio?nombre=${encodeURIComponent(e.exercise)}`} className="font-medium hover:text-accent">
                          {exerciseLabel(e, catalog)}
                        </Link>
                      ) : <span className="font-medium">{exerciseLabel(e, catalog)}</span>}
                    </div>
                    <p className="text-xs text-muted">
                      Plan: {scheme(e)}{e.target != null && ` · ${kgFmt(e.target)} kg`}{muscles && ` · ${muscles}`}
                    </p>
                    {e.notes && <p className="text-xs text-muted">{e.notes}</p>}
                  </div>
                  <div className="text-sm">
                    <p>
                      <span className="text-muted">Última vez{sug.last && <> (<Link href={`/entrenamientos/gimnasio/${sug.last.sessionId}`} className="hover:text-accent">{shortDate(sug.last.date)}</Link>)</>}: </span>
                      <span className="tabular-nums">{sug.last?.text ?? "sin registros"}</span>
                    </p>
                    <p className="mt-0.5">
                      <span className="text-muted">Te toca: </span>
                      <b className="tabular-nums text-accent">{sug.target}</b>
                    </p>
                    <p className="text-xs text-muted">{sug.why}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1">
                      <form action={moveRoutineExercise}>
                        <input type="hidden" name="id" value={e.id} /><input type="hidden" name="dir" value="up" />
                        <button disabled={i === 0} className="rounded px-2 py-1 text-xs text-muted hover:bg-foreground/5 disabled:opacity-30" aria-label="Subir">↑ Subir</button>
                      </form>
                      <form action={moveRoutineExercise}>
                        <input type="hidden" name="id" value={e.id} /><input type="hidden" name="dir" value="down" />
                        <button disabled={i === r.exercises.length - 1} className="rounded px-2 py-1 text-xs text-muted hover:bg-foreground/5 disabled:opacity-30" aria-label="Bajar">↓ Bajar</button>
                      </form>
                      <DeleteButton action={deleteRoutineExercise} id={e.id} />
                      <details className="w-full">
                        <summary className="cursor-pointer select-none px-2 py-1 text-xs text-muted hover:text-foreground">Editar</summary>
                        <div className="mt-2 rounded-lg border border-line p-3">
                          <ActionForm action={updateRoutineExercise} resetOnSuccess={false}>
                            <input type="hidden" name="id" value={e.id} />
                            <ExerciseFields e={e} options={options} />
                          </ActionForm>
                        </div>
                      </details>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        <p className="mt-4 text-xs text-muted">
          Cómo se calcula: se mira la última vez que hiciste cada ejercicio (series revisadas) y el peso que más usaste.
          En progresión, si llegaste al máximo de repeticiones en todas las series, sube el peso; si no, buscás una repetición más.
          En descarga baja al 90 % y a la mitad de las series; en taper, menos series con el mismo peso; en mantenimiento, lo mismo que la última vez.
        </p>
      </Card>

      <div className="mb-6 grid gap-3 lg:grid-cols-2">
        <Card title="Agregar ejercicio">
          <ActionForm action={addRoutineExercise} submitLabel="Agregar">
            <input type="hidden" name="routine_id" value={r.id} />
            <ExerciseFields options={options} />
          </ActionForm>
        </Card>
        <Card title="Datos de la rutina">
          <ActionForm action={updateRoutine} resetOnSuccess={false}>
            <input type="hidden" name="id" value={r.id} />
            <div className="grid gap-3">
              <Field name="name" label="Nombre" type="text" required defaultValue={r.name} />
              <Field name="notes" label="Notas" type="text" defaultValue={r.notes ?? ""} />
            </div>
          </ActionForm>
          <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-xs text-muted">
            <span>Borrar la rutina no borra tus sesiones: solo quedan sin rutina asignada.</span>
            <DeleteButton action={deleteRoutine} id={r.id} />
          </div>
        </Card>
      </div>

      <Card title="Sesiones de esta rutina">
        {done.length === 0 ? (
          <p className="text-sm text-muted">Todavía no hay sesiones. Se reconocen solas si comparten la mayoría de los ejercicios, o podés elegir la rutina desde cada sesión.</p>
        ) : (
          <ul className="divide-y divide-line text-sm">
            {done.slice(0, 15).map(({ s, a }) => (
              <li key={s.id} className="flex items-center justify-between gap-3 py-2">
                <Link href={`/entrenamientos/gimnasio/${s.id}`} className="hover:text-accent">{shortDate(s.date)} · {s.name}</Link>
                <span className="text-xs text-muted">{s.sets.length} series · {a!.auto ? "reconocida sola" : "elegida por vos"}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
