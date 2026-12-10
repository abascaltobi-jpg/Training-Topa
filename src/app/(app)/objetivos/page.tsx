// Objetivos: metas y competencias con cuenta regresiva, y las fases del plan (periodización).
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { shortDate, todayISO } from "@/lib/format";
import { PHASE_KINDS, daysBetween, loadPlan, phaseOn, type Goal } from "@/lib/plan";
import { addGoal, addPhase, deleteGoal, deletePhase, toggleGoal } from "../actions";
import { ActionForm, DeleteButton, Field, SelectField } from "@/components/forms";
import { PHASE_COLOR, PhaseBanner } from "@/components/PlanBits";
import { Card, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Objetivos" };

function countdown(days: number) {
  if (days === 0) return "¡Es hoy!";
  if (days === 1) return "Mañana";
  if (days < 14) return `Faltan ${days} días`;
  return `Faltan ${days} días (${Math.floor(days / 7)} semanas)`;
}

function ToggleDone({ g }: { g: Goal }) {
  return (
    <form action={toggleGoal}>
      <input type="hidden" name="id" value={g.id} />
      <input type="hidden" name="done" value={g.done ? "0" : "1"} />
      <button className="rounded px-2 py-1 text-xs text-muted hover:bg-foreground/5 hover:text-foreground">
        {g.done ? "Desmarcar" : "✓ Cumplido"}
      </button>
    </form>
  );
}

export default async function ObjetivosPage() {
  const supabase = await createClient();
  const today = todayISO();
  const plan = await loadPlan(supabase);

  const upcoming = plan.goals.filter((g) => !g.done && g.due && g.due >= today);
  const past = plan.goals.filter((g) => !g.done && g.due && g.due < today);
  const undated = plan.goals.filter((g) => !g.done && !g.due);
  const done = plan.goals.filter((g) => g.done);

  // Línea de tiempo de las fases
  const ph = plan.phases;
  const t0 = ph[0]?.start, t1 = ph.at(-1)?.end;
  const span = t0 && t1 ? daysBetween(t0, t1) + 1 : 0;
  const pos = (d: string) => (daysBetween(t0!, d) / span) * 100;

  return (
    <>
      <PageHeader title="Objetivos" subtitle="Metas con fecha y las fases del plan" />
      <PhaseBanner phases={plan.phases} today={today} className="mb-6" />

      <div className="mb-6 grid gap-3 lg:grid-cols-2">
        <Card title="Próximos">
          {upcoming.length === 0 && undated.length === 0 ? (
            <p className="text-sm text-muted">No tenés objetivos por delante. Cargá uno abajo.</p>
          ) : (
            <ul className="divide-y divide-line">
              {upcoming.map((g, i) => {
                const d = daysBetween(today, g.due!);
                const p = phaseOn(plan.phases, g.due!);
                return (
                  <li key={g.id} className="py-3 first:pt-0">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className={`font-medium ${i === 0 ? "text-accent" : ""}`}>{g.title}</span>
                      <span className="shrink-0 text-sm tabular-nums">{countdown(d)}</span>
                    </div>
                    <p className="text-xs text-muted">
                      {shortDate(g.due!)}{p && ` · ese día estás en ${p.name} (${PHASE_KINDS[p.kind].label.toLowerCase()})`}
                    </p>
                    {g.detail && <p className="mt-0.5 text-sm text-muted">{g.detail}</p>}
                    <div className="mt-1 flex gap-1"><ToggleDone g={g} /><DeleteButton action={deleteGoal} id={g.id} /></div>
                  </li>
                );
              })}
              {undated.map((g) => (
                <li key={g.id} className="py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-medium">{g.title}</span>
                    <span className="shrink-0 text-sm text-muted">Sin fecha</span>
                  </div>
                  {g.detail && <p className="mt-0.5 text-sm text-muted">{g.detail}</p>}
                  <div className="mt-1 flex gap-1"><ToggleDone g={g} /><DeleteButton action={deleteGoal} id={g.id} /></div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-3">
          {past.length > 0 && (
            <Card title="Ya pasaron · ¿los cumpliste?">
              <ul className="divide-y divide-line">
                {past.map((g) => (
                  <li key={g.id} className="flex items-center justify-between gap-3 py-2">
                    <span><span className="font-medium">{g.title}</span> <span className="text-xs text-muted">· {shortDate(g.due!)}</span></span>
                    <span className="flex gap-1"><ToggleDone g={g} /><DeleteButton action={deleteGoal} id={g.id} /></span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {done.length > 0 && (
            <Card title="Cumplidos">
              <ul className="divide-y divide-line">
                {done.map((g) => (
                  <li key={g.id} className="flex items-center justify-between gap-3 py-2">
                    <span><span className="text-accent">✓</span> {g.title} {g.due && <span className="text-xs text-muted">· {shortDate(g.due)}</span>}</span>
                    <span className="flex gap-1"><ToggleDone g={g} /><DeleteButton action={deleteGoal} id={g.id} /></span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Card title="Nuevo objetivo">
            <ActionForm action={addGoal} submitLabel="Agregar">
              <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
                <Field name="title" label="Qué" type="text" required placeholder="Ej. Bajar a 8 % de grasa" />
                <Field name="due_date" label="Fecha" type="date" />
                <Field name="detail" label="Detalle" type="text" className="sm:col-span-2" placeholder="Ej. ritmo objetivo, lugar, con quién" />
              </div>
            </ActionForm>
          </Card>
        </div>
      </div>

      <Card title="Fases del plan">
        {ph.length === 0 ? (
          <p className="text-sm text-muted">No hay fases cargadas. Sin fases, las sugerencias de peso son de progresión normal.</p>
        ) : (
          <>
            {/* Línea de tiempo: cada fase es un tramo; la raya blanca es hoy */}
            <div className="relative mb-1 h-6 rounded-md bg-foreground/5" role="img"
              aria-label={`Fases del ${shortDate(t0!)} al ${shortDate(t1!)}`}>
              {ph.map((p) => (
                <div key={p.id} title={`${p.name}: ${shortDate(p.start)} al ${shortDate(p.end)}`}
                  className={`absolute inset-y-0 rounded-md border-x-2 border-panel ${PHASE_COLOR[p.kind]}`}
                  style={{ left: `${pos(p.start)}%`, width: `${((daysBetween(p.start, p.end) + 1) / span) * 100}%` }} />
              ))}
              {today >= t0! && today <= t1! && (
                <div className="absolute -inset-y-1 w-0.5 bg-foreground" style={{ left: `${pos(today)}%` }} />
              )}
            </div>
            <div className="relative mb-4 flex justify-between text-xs text-muted">
              <span>{shortDate(t0!)}</span>
              {today >= t0! && today <= t1! && (
                <span className="absolute -translate-x-1/2 text-foreground" style={{ left: `${pos(today)}%` }}>hoy</span>
              )}
              <span>{shortDate(t1!)}</span>
            </div>
            <ul className="divide-y divide-line">
              {ph.map((p) => {
                const state = p.end < today ? "Terminada" : p.start > today ? `Empieza en ${daysBetween(today, p.start)} días` : "En curso";
                return (
                  <li key={p.id} className="flex items-start justify-between gap-3 py-2.5">
                    <div>
                      <p className="flex flex-wrap items-center gap-x-2">
                        <span className={`inline-block h-2.5 w-2.5 rounded-full ${PHASE_COLOR[p.kind]}`} aria-hidden />
                        <span className="font-medium">{p.name}</span>
                        <span className="text-xs text-muted">{PHASE_KINDS[p.kind].label} · {shortDate(p.start)} al {shortDate(p.end)}</span>
                      </p>
                      {p.goal && <p className="text-sm text-muted">{p.goal}</p>}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className={`text-xs ${state === "En curso" ? "text-accent" : "text-muted"}`}>{state}</span>
                      <DeleteButton action={deletePhase} id={p.id} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        <div className="mt-4 border-t border-line pt-4">
          <h3 className="mb-3 text-sm font-medium">Nueva fase</h3>
          <ActionForm action={addPhase} submitLabel="Agregar fase">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Field name="name" label="Nombre" type="text" required className="col-span-2" placeholder="Ej. Bloque de fuerza enero" />
              <SelectField name="kind" label="Tipo" className="col-span-2"
                options={Object.entries(PHASE_KINDS).map(([value, k]) => ({ value, label: `${k.label} — ${k.hint}` }))} />
              <Field name="start_date" label="Desde" type="date" required />
              <Field name="end_date" label="Hasta" type="date" required />
              <Field name="goal" label="Objetivo de la fase" type="text" className="col-span-2" placeholder="Ej. subir 5 kg en press de banca" />
            </div>
          </ActionForm>
        </div>
      </Card>
    </>
  );
}
