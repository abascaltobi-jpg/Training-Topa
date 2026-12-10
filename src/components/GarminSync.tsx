"use client";
// Botón "Actualizar Garmin": pide la sincronización y espera a que termine para refrescar la pantalla.
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { syncGarmin } from "@/app/(app)/actions";
import type { GarminRun } from "@/lib/garminSync";

const when = (iso: string | null) => {
  if (!iso) return "nunca";
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (min < 2) return "recién";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  return h < 24 ? `hace ${h} h` : new Date(iso).toLocaleDateString("es-AR", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Argentina/Buenos_Aires" });
};

export function GarminSync({ lastData, run, configured }: { lastData: string | null; run: GarminRun; configured: boolean }) {
  const router = useRouter();
  // Guardamos cuándo se pidió, para esperar a la corrida NUEVA (no a la anterior).
  const [state, action, pending] = useActionState(
    async (prev: Awaited<ReturnType<typeof syncGarmin>> | null) => ({ ...(await syncGarmin(prev)), at: Date.now() }), null);
  const [live, setLive] = useState<{ run: GarminRun; lastData: string | null }>({ run, lastData });
  const finishedNew = !!state?.at && live.run?.status === "completed" && Date.parse(live.run.startedAt) >= state.at - 60000;
  const running = pending || (!!state?.ok && !finishedNew) || (!state && live.run != null && live.run.status !== "completed");

  // Mientras corre, preguntamos cada 15 s; cuando termina, refrescamos los datos de la pantalla.
  useEffect(() => {
    if (!running || pending) return;
    let done = false;
    const t = setInterval(async () => {
      const r = await fetch("/api/garmin-status", { cache: "no-store" }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
      if (!r || done) return;
      setLive(r);
      if (r.run?.status === "completed" && Date.parse(r.run.startedAt) >= (state?.at ?? 0) - 60000) { done = true; clearInterval(t); router.refresh(); }
    }, 15000);
    return () => { done = true; clearInterval(t); };
  }, [running, pending, router, state?.at]);

  const failed = live.run?.status === "completed" && live.run.ok === false;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      {configured && (
        <form action={action}>
          <button disabled={running} className="btn-ghost text-accent">
            {running ? "Actualizando Garmin…" : "↻ Actualizar Garmin"}
          </button>
        </form>
      )}
      <span className="text-xs text-muted">
        Datos de Garmin: {when(live.lastData)}{!configured && " · se actualizan solos a las 7:17 y 19:43"}
      </span>
      {state?.error && <span role="alert" className="text-xs text-bad">{state.error}</span>}
      {state?.message && running && <span role="status" className="text-xs text-muted">{state.message}</span>}
      {failed && !running && <span className="text-xs text-bad">La última actualización falló{live.run?.url ? <> (<a href={live.run.url} target="_blank" rel="noreferrer" className="underline">ver detalle</a>)</> : ""}.</span>}
    </div>
  );
}
