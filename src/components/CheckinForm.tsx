// Check-in del día: cuatro filas de botones 1–5, tocables en el celular.
import { ActionForm } from "@/components/forms";
import { saveCheckin } from "@/app/(app)/actions";
import { CHECKIN_FIELDS, type Checkin } from "@/lib/checkin";

export function CheckinForm({ day, current }: { day: string; current: Checkin | null }) {
  return (
    <ActionForm action={saveCheckin} submitLabel={current ? "Actualizar" : "Guardar check-in"} resetOnSuccess={false}>
      <input type="hidden" name="day" value={day} />
      <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {CHECKIN_FIELDS.map((f) => (
          <fieldset key={f.key}>
            <legend className="mb-1 text-sm">{f.label}</legend>
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map((v) => (
                <label key={v} className="flex-1">
                  <input type="radio" name={f.key} value={v} defaultChecked={current?.[f.key] === v} className="peer sr-only" />
                  <span className="grid h-10 cursor-pointer place-items-center rounded-lg border border-line text-sm tabular-nums transition-colors hover:bg-foreground/5 peer-checked:border-accent peer-checked:bg-accent peer-checked:font-medium peer-checked:text-on-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent">
                    {v}
                  </span>
                </label>
              ))}
            </div>
            <p className="mt-0.5 flex justify-between text-[11px] text-muted"><span>1 · {f.low}</span><span>{f.high} · 5</span></p>
          </fieldset>
        ))}
      </div>
      <label className="mt-3 block">
        <span className="mb-1 block text-xs text-muted">Nota (opcional)</span>
        <input type="text" name="notes" maxLength={500} defaultValue={current?.notes ?? ""} className="input" placeholder="ej.: dormí mal, me dolían las piernas" />
      </label>
    </ActionForm>
  );
}
