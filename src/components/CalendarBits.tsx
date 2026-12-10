"use client";
// Calendario: grilla mensual con detalle del día elegido, lista de eventos y formulario para agregarlos.
import { useState } from "react";
import Link from "next/link";
import { addEvent, deleteEvent, skipEventDay } from "@/app/(app)/actions";
import { ActionForm, Field } from "@/components/forms";
import { EVENT_KINDS, type EventKind } from "@/lib/events";

export type CalEventView = { id: string; title: string; kind: EventKind; time: string | null; repeat: boolean; replaces: boolean; notes: string | null };
export type DoneItem = { text: string; detail: string; href?: string };
export type DayCell = {
  date: string; inMonth: boolean; phaseDot: string | null; phaseLabel: string | null;
  planText: string; planHref?: string; rest: boolean; overridden: boolean;
  events: CalEventView[]; done: DoneItem[]; status: "hecho" | "no" | "hoy" | null;
};

const WD = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const dayNum = (iso: string) => Number(iso.slice(8, 10));
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const longDay = (iso: string) =>
  cap(new Date(`${iso}T12:00:00Z`).toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }));

/** Formulario para agregar un evento (carrera, fútbol, etc.). */
export function EventForm({ date, routines }: { date: string; routines: { id: string; name: string }[] }) {
  const [kind, setKind] = useState<EventKind>("deporte");
  const [repeat, setRepeat] = useState(false);
  return (
    <ActionForm action={addEvent} submitLabel="Agregar evento" key={date}>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Field name="title" label="Qué" type="text" required className="col-span-2" placeholder="Ej. Fútbol, Carrera 10K, Cumple" />
        <label className={`block ${kind === "gym" ? "" : "col-span-2"}`}>
          <span className="mb-1 block text-xs text-muted">Tipo</span>
          <select name="kind" className="input" value={kind} onChange={(e) => setKind(e.target.value as EventKind)}>
            {Object.entries(EVENT_KINDS).map(([v, k]) => <option key={v} value={v}>{k.label}</option>)}
          </select>
        </label>
        {kind === "gym" ? (
          <label className="block">
            <span className="mb-1 block text-xs text-muted">Rutina</span>
            <select name="routine_id" className="input" defaultValue="">
              <option value="">—</option>
              {routines.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </label>
        ) : null}
        <Field name="event_date" label="Día" type="date" required defaultValue={date} />
        <Field name="start_time" label="Hora (opcional)" type="time" />
        <label className="col-span-2 flex items-center gap-2 self-end pb-2 text-sm">
          <input type="checkbox" name="replaces_plan" defaultChecked className="h-4 w-4" />
          Reemplaza lo planificado ese día
        </label>
        <label className="col-span-2 flex items-center gap-2 text-sm">
          <input type="checkbox" name="repeat_weekly" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} className="h-4 w-4" />
          Se repite todas las semanas
        </label>
        {repeat && <Field name="repeat_until" label="Hasta (vacío = sin fin)" type="date" className="col-span-2" />}
        <Field name="notes" label="Nota" type="text" className="col-span-2 md:col-span-4" placeholder="Opcional" />
      </div>
    </ActionForm>
  );
}

/** Eventos de un día, con borrar (todo el evento) o sacar solo ese día (si se repite). */
export function EventList({ date, events }: { date: string; events: CalEventView[] }) {
  if (!events.length) return null;
  return (
    <ul className="space-y-2">
      {events.map((e) => (
        <li key={e.id} className="flex flex-wrap items-center gap-2 text-sm">
          <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${EVENT_KINDS[e.kind].dot}`} aria-hidden />
          <span className="font-medium">{e.time && <span className="tabular-nums text-muted">{e.time} </span>}{e.title}</span>
          <span className="text-xs text-muted">
            {EVENT_KINDS[e.kind].label}{e.repeat ? " · todas las semanas" : ""}{e.replaces ? " · reemplaza el plan" : ""}{e.notes ? ` · ${e.notes}` : ""}
          </span>
          <span className="ml-auto flex gap-1">
            {e.repeat && (
              <form action={skipEventDay}>
                <input type="hidden" name="id" value={e.id} /><input type="hidden" name="date" value={date} />
                <button className="rounded px-2 py-1 text-xs text-muted hover:bg-foreground/5">Solo este día no</button>
              </form>
            )}
            <form action={deleteEvent} onSubmit={(ev) => { if (!confirm(e.repeat ? "¿Borrar el evento de todas las semanas?" : "¿Borrar este evento?")) ev.preventDefault(); }}>
              <input type="hidden" name="id" value={e.id} />
              <button className="rounded px-2 py-1 text-xs text-muted hover:bg-bad/10 hover:text-bad">{e.repeat ? "Borrar todos" : "Borrar"}</button>
            </form>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Vista mensual: tocás un día y abajo aparece el detalle y el formulario para agregar un evento. */
export function MonthCalendar({ cells, today, routines }: { cells: DayCell[]; today: string; routines: { id: string; name: string }[] }) {
  const first = cells.find((c) => c.inMonth)!.date;
  const [sel, setSel] = useState<string>(cells.some((c) => c.date === today && c.inMonth) ? today : first);
  const c = cells.find((x) => x.date === sel) ?? cells[0];

  return (
    <>
      <div className="mb-4 overflow-hidden rounded-xl border border-line bg-panel">
        <div className="grid grid-cols-7 border-b border-line text-center text-xs text-muted">
          {WD.map((d) => <div key={d} className="py-2">{d}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((d, i) => {
            const isToday = d.date === today, isSel = d.date === sel;
            return (
              <button key={d.date} onClick={() => setSel(d.date)} aria-pressed={isSel}
                aria-label={`${longDay(d.date)}: ${d.planText}${d.events.length ? `, ${d.events.map((e) => e.title).join(", ")}` : ""}`}
                className={`relative flex min-h-[4.5rem] flex-col items-stretch gap-0.5 border-line p-1 text-left text-[11px] leading-tight transition-colors sm:min-h-28 sm:p-1.5 sm:text-xs
                  ${i % 7 ? "border-l" : ""} ${i >= 7 ? "border-t" : ""} ${d.inMonth ? "" : "bg-foreground/[0.03] text-muted/60"}
                  ${isSel ? "bg-accent/10 ring-2 ring-inset ring-accent" : "hover:bg-foreground/5"}`}>
                {d.phaseDot && <span className={`absolute inset-x-0 top-0 h-0.5 ${d.phaseDot} opacity-70`} aria-hidden />}
                <span className="flex items-center justify-between">
                  <span className={`tabular-nums ${isToday ? "flex h-5 w-5 items-center justify-center rounded-full bg-accent font-semibold text-on-accent" : "font-medium"}`}>{dayNum(d.date)}</span>
                  {d.status === "hecho" && <span className="text-accent" aria-hidden>✓</span>}
                  {d.status === "no" && <span className="text-bad" aria-hidden>✗</span>}
                </span>
                <span className={`hidden truncate sm:block ${d.rest ? "text-muted" : ""} ${d.overridden ? "line-through decoration-muted/50" : ""}`}>
                  {d.overridden ? "" : d.planText}
                </span>
                {d.events.slice(0, 3).map((e) => (
                  <span key={e.id} className="flex items-center gap-1 truncate">
                    <span className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${EVENT_KINDS[e.kind].dot}`} aria-hidden />
                    <span className="hidden truncate sm:inline">{e.title}</span>
                  </span>
                ))}
                {!d.overridden && !d.rest && <span className="truncate text-muted sm:hidden">{d.planText.slice(0, 6)}</span>}
                {d.done.length > 0 && <span className="mt-auto hidden truncate text-muted sm:block">✓ {d.done.map((x) => x.text).join(", ")}</span>}
              </button>
            );
          })}
        </div>
      </div>

      <div key={sel} className="grid gap-3 animate-[fadein_.2s_ease-out] lg:grid-cols-2">
        <section className="rounded-xl border border-line bg-panel p-5">
          <h3 className="mb-1 font-medium">{longDay(c.date)}{c.date === today && <span className="ml-2 text-xs normal-case text-accent">hoy</span>}</h3>
          {c.phaseLabel && <p className="mb-3 text-xs text-muted">{c.phaseLabel}</p>}
          <p className="text-xs text-muted">Toca</p>
          <p className="mb-3 text-sm">
            {c.planHref ? <Link href={c.planHref} className="hover:text-accent">{c.planText}</Link> : c.planText}
            {c.overridden && <span className="ml-2 text-xs text-muted">(por un evento, en vez de la semana tipo)</span>}
          </p>
          {c.events.length > 0 && <><p className="mb-1 text-xs text-muted">Eventos</p><div className="mb-3"><EventList date={c.date} events={c.events} /></div></>}
          {c.done.length > 0 && (
            <>
              <p className="text-xs text-muted">Hecho</p>
              <ul className="space-y-0.5 text-sm">
                {c.done.map((x, i) => (
                  <li key={i}>{x.href ? <Link href={x.href} className="hover:text-accent">{x.text}</Link> : x.text}<span className="text-xs text-muted"> · {x.detail}</span></li>
                ))}
              </ul>
            </>
          )}
          {c.status && (
            <p className={`mt-2 text-xs ${c.status === "hecho" ? "text-accent" : c.status === "no" ? "text-bad" : "text-muted"}`}>
              {c.status === "hecho" ? "✓ Cumplido" : c.status === "no" ? "✗ No se hizo" : "○ Pendiente"}
            </p>
          )}
        </section>
        <section className="rounded-xl border border-line bg-panel p-5">
          <h3 className="mb-3 text-sm font-medium text-muted">Agregar evento este día</h3>
          <EventForm date={c.date} routines={routines} />
        </section>
      </div>

      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        {Object.entries(EVENT_KINDS).map(([k, v]) => (
          <span key={k} className="flex items-center gap-1.5"><span className={`inline-block h-2 w-2 rounded-full ${v.dot}`} />{v.label}</span>
        ))}
        <span>· La línea de color arriba de cada día es la fase del plan.</span>
      </div>
    </>
  );
}
