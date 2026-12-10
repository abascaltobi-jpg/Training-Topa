"use client";
// Piezas de formulario: campos, botón de guardar y botón de borrar.
import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { ActionResult } from "@/lib/types";

/** Formulario que muestra errores, y se limpia solo cuando se guardó bien. */
export function ActionForm({
  action, children, className = "", submitLabel = "Guardar", resetOnSuccess = true,
}: {
  action: (prev: ActionResult, fd: FormData) => Promise<ActionResult>;
  children: ReactNode;
  className?: string;
  submitLabel?: string;
  /** Vaciar el formulario después de guardar (sí para cargas nuevas, no para editar). */
  resetOnSuccess?: boolean;
}) {
  const [state, formAction] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);
  return (
    <form ref={ref} action={formAction} className={className}>
      {children}
      <div className="mt-4 flex items-center gap-3">
        <SubmitButton label={submitLabel} />
        {state?.error && <p role="alert" className="text-sm text-bad">{state.error}</p>}
        {state?.ok && <p role="status" className="text-sm text-accent">Guardado ✓</p>}
      </div>
    </form>
  );
}

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return <button disabled={pending} className="btn-primary">{pending ? "Guardando…" : label}</button>;
}

/** Campo numérico o de texto con su etiqueta. Acepta coma decimal (72,5). */
export function Field({
  name, label, unit, type = "decimal", required, defaultValue, placeholder, className = "",
}: {
  name: string; label: string; unit?: string; type?: "decimal" | "text" | "date" | "time";
  required?: boolean; defaultValue?: string; placeholder?: string; className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs text-muted">
        {label}{unit && <span className="text-muted/70"> ({unit})</span>}{required && " *"}
      </span>
      <input
        name={name}
        type={type === "date" || type === "time" ? type : "text"}
        inputMode={type === "decimal" ? "decimal" : undefined}
        pattern={type === "decimal" ? "[0-9]+([.,][0-9]+)?" : undefined}
        required={required}
        defaultValue={defaultValue}
        placeholder={placeholder}
        autoComplete="off"
        className="input"
      />
    </label>
  );
}

/** Botón "borrar" de una fila, con confirmación. */
export function DeleteButton({ action, id }: { action: (fd: FormData) => Promise<void>; id: string }) {
  return (
    <form
      action={action}
      onSubmit={(e) => { if (!confirm("¿Borrar este registro?")) e.preventDefault(); }}
    >
      <input type="hidden" name="id" value={id} />
      <button className="rounded px-2 py-1 text-xs text-muted hover:bg-bad/10 hover:text-bad" aria-label="Borrar">
        Borrar
      </button>
    </form>
  );
}

/** Lista desplegable con su etiqueta. */
export function SelectField({
  name, label, options, defaultValue, required, className = "",
}: {
  name: string; label: string; options: { value: string; label: string }[];
  defaultValue?: string; required?: boolean; className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs text-muted">{label}{required && " *"}</span>
      <select name={name} defaultValue={defaultValue} required={required} className="input">
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}
