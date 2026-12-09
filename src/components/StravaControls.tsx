"use client";
// Botones de Strava: sincronizar ahora y desconectar.
import { useActionState } from "react";
import { disconnectStrava, syncStrava } from "@/app/(app)/actions";

export function SyncButton() {
  const [state, action, pending] = useActionState(syncStrava, null);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <form action={action}>
        <button disabled={pending} className="btn-primary">{pending ? "Sincronizando…" : "Sincronizar ahora"}</button>
      </form>
      {state?.error && <p role="alert" className="text-sm text-red-400">{state.error}</p>}
      {state?.message && <p role="status" className="text-sm text-accent">{state.message}</p>}
    </div>
  );
}

export function DisconnectButton() {
  return (
    <form action={disconnectStrava}
      onSubmit={(e) => {
        if (!confirm("¿Desconectar Strava? Se borran de Training Topa las actividades importadas (en Strava no se toca nada). Podés volver a conectar cuando quieras.")) e.preventDefault();
      }}>
      <button className="btn-ghost text-xs">Desconectar Strava</button>
    </form>
  );
}
