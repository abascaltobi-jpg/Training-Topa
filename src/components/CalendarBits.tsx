"use client";
// Calendario: grilla mensual con detalle del día elegido, lista de eventos y formulario para agregarlos.
import { createContext, useContext, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { addEvent, deleteEvent, movePlan, resetDay, skipEventDay } from "@/app/(app)/actions";
import { ActionForm, Field } from "@/components/forms";
import { EVENT_KINDS, type EventKind } from "@/lib/events";

export type CalEventView = { id: string; title: string; kind: EventKind; time: string | null; repeat: boolean; replaces: boolean; notes: string | null };
export type DoneItem = { text: string; detail: string; href?: string };
export type DayCell = {
  date: string; inMonth: boolean; phaseDot: string | null; phaseLabel: string | null;
  planText: string; planHref?: string; rest: boolean; overridden: boolean; moved: boolean; movedFrom: string | null;
  events: CalEventView[]; done: DoneItem[]; status: "hecho" | "no" | "hoy" | null;
};

const WD = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

// ───────────── Reacomodar: mover lo de un día a otro ─────────────
// En compu se arrastra; en el celular se toca "↔ Mover" y después el día destino. Mover = intercambiar los dos días.
type MoveCtx = { from: string | null; busy: string[]; start: (d: string) => void; drop: (d: string) => void; cancel: () => void };
const Move = createContext<MoveCtx>({ from: null, busy: [], start: () => {}, drop: () => {}, cancel: () => {} });
export const useMove = () => useContext(Move);

export function MoveProvider({ children }: { children: ReactNode }) {
  const [from, setFrom] = useState<string | null>(null);
  const [busy, setBusy] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const drop = (to: string) => {
    if (!from) return;
    const f = from; setFrom(null);
    if (f === to) return;
    setBusy([f, to]); setError(null);
    startTransition(async () => {
      const r = await movePlan(f, to);
      if (r?.error) setError(r.error);
      setBusy([]);
    });
  };
  return (
    <Move.Provider value={{ from, busy, start: (d) => {
      setError(null); setFrom(d);
      // Si el calendario quedó fuera de la vista (ej. tocaste Mover en el detalle, en el celular), lo subimos
      const g = document.getElementById("cal-grid");
      if (g && g.getBoundingClientRect().top < 0) g.scrollIntoView({ behavior: "smooth", block: "start" });
    }, drop, cancel: () => setFrom(null) }}>
      {from && (
        <div className="sticky top-2 z-30 mb-3 flex items-center justify-between gap-3 rounded-lg border border-accent bg-panel px-3 py-2 text-sm shadow-lg animate-[fadein_.15s_ease-out]">
          <span>↔ Moviendo lo del <b>{longDay(from).toLowerCase()}</b>: tocá (o soltá en) el día al que lo querés llevar. Se intercambian.</span>
          <button onClick={() => setFrom(null)} className="btn-ghost text-xs">Cancelar</button>
        </div>
      )}
      {error && <p role="alert" className="mb-3 text-sm text-bad">{error}</p>}
      {children}
    </Move.Provider>
  );
}

/** Envuelve un día: recibe lo que soltás encima, o el toque en modo mover. */
export function MoveCell({ date, className = "", children }: { date: string; className?: string; children: ReactNode }) {
  const m = useMove();
  const [over, setOver] = useState(false);
  const target = !!m.from && m.from !== date;
  return (
    <div
      onDragOver={(e) => { if (m.from) { e.preventDefault(); setOver(true); } }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); m.drop(date); }}
      onClickCapture={(e) => { if (target) { e.preventDefault(); e.stopPropagation(); m.drop(date); } }}
      className={`relative transition-[box-shadow,opacity] duration-150 ${className} ${target ? "cursor-copy" : ""}
        ${over ? "ring-2 ring-accent" : target ? "ring-1 ring-dashed ring-accent/50" : ""} ${m.from === date ? "opacity-50" : ""}
        ${m.busy.includes(date) ? "animate-pulse" : ""}`}>
      {children}
    </div>
  );
}

/** Botón/asa para mover lo que toca ese día. */
export function MoveHandle({ date, compact = false }: { date: string; compact?: boolean }) {
  const m = useMove();
  return (
    <button type="button" draggable
      onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", date); m.start(date); }}
      onDragEnd={() => setTimeout(() => m.cancel(), 50)}
      onClick={(e) => { e.stopPropagation(); if (m.from === date) m.cancel(); else m.start(date); }}
      title="Mover a otro día (arrastrá o tocá y elegí el día)"
      className={`cursor-grab rounded px-1.5 py-0.5 text-xs text-muted hover:bg-foreground/5 hover:text-accent active:cursor-grabbing ${m.from === date ? "text-accent" : ""}`}>
      ↔{compact ? "" : " Mover"}
    </button>
  );
}

/** "Volver a la semana tipo" para un día reacomodado. */
export function ResetDay({ date, from }: { date: string; from: string | null }) {
  return (
    <form action={resetDay} className="inline">
      <input type="hidden" name="date" value={date} />
      <span className="text-xs text-muted">Reacomodado{from ? ` (era del ${Number(from.slice(8))}/${Number(from.slice(5, 7))})` : ""} · </span>
      <button className="text-xs text-muted underline-offset-2 hover:text-accent hover:underline">↺ volver a la semana tipo</button>
    </form>
  );
}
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
export function MonthCalendar(props: { cells: DayCell[]; today: string; routines: { id: string; name: string }[] }) {
  return <MoveProvider><MonthGrid {...props} /></MoveProvider>;
}

function MonthGrid({ cells, today, routines }: { cells: DayCell[]; today: string; routines: { id: string; name: string }[] }) {
  const first = cells.find((c) => c.inMonth)!.date;
  const [sel, setSel] = useState<string>(cells.some((c) => c.date === today && c.inMonth) ? today : first);
  const move = useMove();
  const c = cells.find((x) => x.date === sel) ?? cells[0];

  return (
    <>
      <div id="cal-grid" className="mb-4 scroll-mt-20 overflow-hidden rounded-xl border border-line bg-panel">
        <div className="grid grid-cols-7 border-b border-line text-center text-xs text-muted">
          {WD.map((d) => <div key={d} className="py-2">{d}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((d, i) => {
            const isToday = d.date === today, isSel = d.date === sel;
            return (
              <MoveCell key={d.date} date={d.date} className={`${i % 7 ? "border-l" : ""} ${i >= 7 ? "border-t" : ""} border-line`}>
              <button onClick={() => setSel(d.date)} aria-pressed={isSel}
                draggable={!d.rest || d.moved}
                onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; move.start(d.date); }}
                onDragEnd={() => setTimeout(() => move.cancel(), 50)}
                aria-label={`${longDay(d.date)}: ${d.planText}${d.events.length ? `, ${d.events.map((e) => e.title).join(", ")}` : ""}`}
                className={`relative flex h-full min-h-[4.5rem] w-full flex-col items-stretch gap-0.5 p-1 text-left text-[11px] leading-tight transition-colors sm:min-h-28 sm:p-1.5 sm:text-xs
                  ${d.inMonth ? "" : "bg-foreground/[0.03] text-muted/60"}
                  ${isSel ? "bg-accent/10 ring-2 ring-inset ring-accent" : "hover:bg-foreground/5"}`}>
                {d.phaseDot && <span className={`absolute inset-x-0 top-0 h-0.5 ${d.phaseDot} opacity-70`} aria-hidden />}
                <span className="flex items-center justify-between">
                  <span className={`tabular-nums ${isToday ? "flex h-5 w-5 items-center justify-center rounded-full bg-accent font-semibold text-on-accent" : "font-medium"}`}>{dayNum(d.date)}</span>
                  {d.status === "hecho" && <span className="text-accent" aria-hidden>✓</span>}
                  {d.status === "no" && <span className="text-bad" aria-hidden>✗</span>}
                </span>
                <span className={`hidden truncate sm:block ${d.rest ? "text-muted" : ""}`}>
                  {d.overridden ? "" : <>{d.moved && <span className="text-accent" title="Reacomodado">↔ </span>}{d.planText}</>}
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
              </MoveCell>
            );
          })}
        </div>
      </div>

      <div key={sel} className="grid gap-3 animate-[fadein_.2s_ease-out] lg:grid-cols-2">
        <section className="rounded-xl border border-line bg-panel p-5">
          <h3 className="mb-1 font-medium">{longDay(c.date)}{c.date === today && <span className="ml-2 text-xs normal-case text-accent">hoy</span>}</h3>
          {c.phaseLabel && <p className="mb-3 text-xs text-muted">{c.phaseLabel}</p>}
          <p className="flex items-center justify-between text-xs text-muted">Toca <MoveHandle date={c.date} /></p>
          <p className="text-sm">
            {c.planHref ? <Link href={c.planHref} className="hover:text-accent">{c.planText}</Link> : c.planText}
            {c.overridden && <span className="ml-2 text-xs text-muted">(por un evento, en vez de la semana tipo)</span>}
          </p>
          <div className="mb-3">{c.moved && <ResetDay date={c.date} from={c.movedFrom} />}</div>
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
        <span>· La línea de color arriba de cada día es la fase del plan. · ↔ = reacomodado. Para mover un día: arrastralo, o tocá &quot;↔ Mover&quot; y después el día destino.</span>
      </div>
    </>
  );
}
