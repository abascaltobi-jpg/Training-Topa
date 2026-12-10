"use client";
// Botón ↻ del Panel: actualiza Strava al instante y pide Garmin; cuando Garmin termina, refresca la pantalla.
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { syncAll } from "@/app/(app)/actions";

export function RefreshAll() {
  const router = useRouter();
  const [state, action, pending] = useActionState(
    async (prev: Awaited<ReturnType<typeof syncAll>> | null) => ({ ...(await syncAll(prev)), at: Date.now() }), null);
  const [doneAt, setDoneAt] = useState(0);
  const waiting = !!state?.garmin && doneAt < state.at;
  const busy = pending || waiting;

  // Garmin tarda unos minutos: preguntamos cada 15 s hasta que termina la corrida nueva (máximo 6 min).
  useEffect(() => {
    if (!waiting || !state) return;
    const t = setInterval(async () => {
      const r = await fetch("/api/garmin-status", { cache: "no-store" }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
      const finished = r?.run?.status === "completed" && Date.parse(r.run.startedAt) >= state.at - 60000;
      if (finished || Date.now() - state.at > 6 * 60000) { clearInterval(t); setDoneAt(Date.now()); router.refresh(); }
    }, 15000);
    return () => clearInterval(t);
  }, [waiting, state, router]);

  return (
    <div className="flex shrink-0 flex-col items-end gap-1">
      <form action={action}>
        <button disabled={busy} aria-label="Actualizar todo (Strava y Garmin)" title="Actualizar todo (Strava y Garmin)"
          className="flex h-10 items-center gap-2 rounded-full border border-line bg-panel px-3 text-sm hover:border-accent hover:text-accent disabled:opacity-70">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
            className={busy ? "animate-spin" : ""} aria-hidden>
            <path d="M21 12a9 9 0 1 1-2.64-6.36" /><path d="M21 3v6h-6" />
          </svg>
          <span className="hidden sm:inline">{pending ? "Actualizando…" : waiting ? "Esperando Garmin…" : "Actualizar"}</span>
        </button>
      </form>
      {state?.error && <p role="alert" className="max-w-56 text-right text-xs text-bad">{state.error}</p>}
      {state?.message && <p role="status" className="max-w-64 text-right text-xs text-muted">{waiting ? state.message : state.message.replace("Garmin actualizándose (2-3 min)", "Garmin al día")}</p>}
    </div>
  );
}
