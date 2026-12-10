"use client";
// Formulario para subir una foto de progreso. Antes de subirla la achica (lado mayor 1600 px, JPG),
// así pesa poco y sube rápido desde el teléfono.
import { useActionState, useRef, useState } from "react";
import type { ActionResult } from "@/lib/types";

async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error("No se pudo procesar"))), "image/jpeg", 0.85));
}

export function PhotoUpload({ action, today }: { action: (p: ActionResult, fd: FormData) => Promise<ActionResult>; today: string }) {
  const [busy, setBusy] = useState(false);
  const [state, run] = useActionState(async (prev: ActionResult, fd: FormData) => {
    const f = fd.get("foto");
    if (f instanceof File && f.size > 0) {
      try { fd.set("foto", new File([await shrink(f)], "foto.jpg", { type: "image/jpeg" })); } catch { /* si no se puede achicar, va la original */ }
    }
    const r = await action(prev, fd);
    if (r && "ok" in r) ref.current?.reset();
    setBusy(false);
    return r;
  }, null);
  const ref = useRef<HTMLFormElement>(null);
  return (
    <form ref={ref} action={run} onSubmit={() => setBusy(true)} className="grid gap-3 sm:grid-cols-2">
      <label className="block sm:col-span-2">
        <span className="mb-1 block text-xs text-muted">Foto *</span>
        <input name="foto" type="file" accept="image/*" required className="input file:mr-3 file:rounded file:border-0 file:bg-foreground/10 file:px-2 file:py-1 file:text-foreground" />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs text-muted">Fecha *</span>
        <input name="taken_on" type="date" defaultValue={today} max={today} required className="input" />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs text-muted">Pose *</span>
        <select name="pose" defaultValue="frente" className="input">
          <option value="frente">Frente</option><option value="perfil">Perfil</option><option value="espalda">Espalda</option>
        </select>
      </label>
      <label className="block sm:col-span-2">
        <span className="mb-1 block text-xs text-muted">Nota</span>
        <input name="notes" type="text" maxLength={300} placeholder="ej.: en ayunas, misma luz" className="input" />
      </label>
      <div className="flex items-center gap-3 sm:col-span-2">
        <button className="btn-primary" disabled={busy}>{busy ? "Subiendo…" : "Subir foto"}</button>
        {state && "error" in state && <p className="text-sm text-bad">{state.error}</p>}
        {state && "ok" in state && !busy && <p className="text-sm text-good">✓ Foto guardada</p>}
      </div>
      <p className="text-xs text-muted sm:col-span-2">Las fotos son privadas: solo las ves vos, con tu usuario.</p>
    </form>
  );
}
