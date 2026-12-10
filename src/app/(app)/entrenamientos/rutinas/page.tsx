// Rutinas: las que tenés armadas, qué día toca cada una y cuándo la hiciste por última vez.
import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { shortDate, todayISO } from "@/lib/format";
import { loadGym } from "@/lib/gym";
import { exerciseLabel, loadPlan, routineFor, scheme } from "@/lib/plan";
import { WEEKDAYS } from "@/lib/types";
import { createRoutine } from "../../actions";
import { ActionForm, Field } from "@/components/forms";
import { PhaseBanner } from "@/components/PlanBits";
import { ENTRENAMIENTOS_TABS, FUERZA_TABS, Tabs } from "@/components/Tabs";
import { Card, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Rutinas" };

export default async function RutinasPage() {
  const supabase = await createClient();
  const today = todayISO();
  const [plan, { sessions, catalog }] = await Promise.all([loadPlan(supabase), loadGym(supabase)]);

  // Última vez que hiciste cada rutina
  const lastDone = new Map<string, { date: string; id: number }>();
  for (const s of sessions) {
    const r = routineFor(s, plan.routines);
    if (r && (!lastDone.has(r.routine.id) || lastDone.get(r.routine.id)!.date < s.date)) lastDone.set(r.routine.id, { date: s.date, id: s.id });
  }
  const daysOf = (id: string) => WEEKDAYS.filter((d) => plan.week[d.weekday]?.routineId === id).map((d) => d.label.toLowerCase());

  return (
    <>
      <PageHeader title="Entrenamientos" subtitle="Tus rutinas y qué te toca hacer en cada una" />
      <Tabs items={ENTRENAMIENTOS_TABS} active="/entrenamientos/gimnasio" />
      <Tabs items={FUERZA_TABS} active="/entrenamientos/rutinas" sub />
      <PhaseBanner phases={plan.phases} today={today} className="mb-6" />

      {plan.routines.length === 0 && (
        <p className="mb-6 text-sm text-muted">Todavía no tenés rutinas. Creá la primera abajo.</p>
      )}

      <div className="mb-6 grid gap-3 lg:grid-cols-2">
        {plan.routines.map((r) => {
          const days = daysOf(r.id);
          const last = lastDone.get(r.id);
          return (
            <Link key={r.id} href={`/entrenamientos/rutinas/${r.id}`}
              className="group block rounded-xl border border-line bg-panel p-4 transition-colors hover:border-accent/50">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="font-medium group-hover:text-accent">{r.name}</h2>
                <span className="text-xs text-muted">{days.length ? `Toca el ${days.join(" y el ")}` : "Sin día asignado"}</span>
              </div>
              {r.notes && <p className="mt-0.5 text-sm text-muted">{r.notes}</p>}
              {r.exercises.length ? (
                <ul className="mt-3 space-y-1 text-sm">
                  {r.exercises.map((e) => (
                    <li key={e.id} className="flex justify-between gap-3">
                      <span className="truncate">{exerciseLabel(e, catalog)}</span>
                      <span className="shrink-0 tabular-nums text-muted">{scheme(e)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-sm text-muted">Sin ejercicios todavía: entrá para cargarlos.</p>
              )}
              <p className="mt-3 text-xs text-muted">
                {last ? `Última vez: ${shortDate(last.date)}` : "Todavía no hay sesiones de esta rutina"}
              </p>
            </Link>
          );
        })}
      </div>

      <Card title="Nueva rutina">
        <ActionForm action={createRoutine} submitLabel="Crear rutina">
          <div className="grid gap-3 sm:grid-cols-[14rem_1fr]">
            <Field name="name" label="Nombre" type="text" required placeholder="Ej. Upper C" />
            <Field name="notes" label="Notas" type="text" placeholder="Ej. Hombros y brazos + abs" />
          </div>
        </ActionForm>
        <p className="mt-3 text-xs text-muted">
          Para decidir qué día toca cada rutina, andá a <Link href="/calendario" className="text-accent hover:underline">Calendario</Link>.
        </p>
      </Card>
    </>
  );
}
