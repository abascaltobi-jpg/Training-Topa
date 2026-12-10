// Ajustes: ejercicios sin mapear (para completarlos a mano) y respaldo de toda la información.
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { MUSCLE_ES, MUSCLE_ORDER, loadGym, unmappedExercises, type MappingRow } from "@/lib/gym";
import { BACKUP_TABLES } from "@/lib/backup";
import { shortDate } from "@/lib/format";
import { ActionForm, DeleteButton, Field, SelectField } from "@/components/forms";
import { Card, PageHeader } from "@/components/ui";
import { deleteMapping, saveMapping } from "./actions";

export const metadata: Metadata = { title: "Ajustes" };

const TABLE_ES: Record<string, string> = {
  weigh_ins: "Pesajes", anthropometry: "Antropometría", meals: "Comidas", nutrition_targets: "Objetivos por día (viejo)",
  nutrition_plan: "Objetivo nutricional", activities: "Actividades de Strava", strength_sessions: "Sesiones de gimnasio",
  strength_sets: "Series de gimnasio", garmin_daily: "Recuperación (Garmin)", routines: "Rutinas", routine_exercises: "Ejercicios de rutinas",
  week_plan: "Semana tipo", training_phases: "Fases", goals: "Objetivos", exercise_mappings: "Ejercicios mapeados", progress_photos: "Fotos (datos)",
};

export default async function AjustesPage() {
  const supabase = await createClient();
  const [gym, { data: maps }] = await Promise.all([
    loadGym(supabase),
    supabase.from("exercise_mappings").select("source_name, catalog_name, name_es, muscle_groups").order("source_name"),
  ]);
  const unmapped = unmappedExercises(gym.sessions, gym.catalog);
  const unknown = unmapped.find((u) => u.name === "Unknown");
  const pending = unmapped.filter((u) => u.name !== "Unknown");
  const options = gym.catalog.options();
  const muscles = MUSCLE_ORDER.map((m) => ({ value: m, label: MUSCLE_ES[m] }));

  return (
    <>
      <PageHeader title="Ajustes" subtitle="Ejercicios sin mapear y respaldo de tus datos" />

      <Card title={`Ejercicios sin mapear (${pending.length})`} className="mb-6">
        <p className="mb-3 text-sm text-muted">
          Son nombres que llegan de Garmin y no sabemos qué músculos trabajan, así que sus series no suman al volumen por músculo.
          Decí si es igual a un ejercicio del catálogo, o elegí sus músculos (el principal suma 1 serie; los secundarios, ½).
        </p>
        {pending.length === 0 ? <p className="text-sm text-good">✓ Todos los ejercicios están mapeados.</p> : (
          <ul className="divide-y divide-line">
            {pending.map((u) => (
              <li key={u.name} className="py-4">
                <p className="font-medium">{u.name} <span className="text-xs font-normal text-muted">· {u.sets} series · última vez {shortDate(u.last)}{u.category ? ` · categoría Garmin: ${u.category}` : ""}</span></p>
                <ActionForm action={saveMapping} submitLabel="Guardar" className="mt-2">
                  <input type="hidden" name="source_name" value={u.name} />
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <SelectField name="catalog_name" label="Es igual a…" options={[{ value: "", label: "— (es otro ejercicio)" }, ...options]} />
                    <Field name="name_es" label="…o nombre en castellano" type="text" />
                    <SelectField name="main" label="Músculo principal" options={[{ value: "", label: "—" }, ...muscles]} />
                    <fieldset className="text-xs">
                      <legend className="mb-1 text-muted">Secundarios</legend>
                      <div className="flex flex-wrap gap-x-3 gap-y-1">
                        {muscles.map((m) => (
                          <label key={m.value} className="flex items-center gap-1"><input type="checkbox" name="extra" value={m.value} />{m.label}</label>
                        ))}
                      </div>
                    </fieldset>
                  </div>
                </ActionForm>
              </li>
            ))}
          </ul>
        )}
        {unknown && (
          <p className="mt-3 rounded-lg bg-foreground/5 px-3 py-2 text-sm text-muted">
            Además hay <b className="text-foreground">{unknown.sets} series</b> que Garmin no reconoció (&quot;sin identificar&quot;, la última el {shortDate(unknown.last)}).
            Eso se corrige en Garmin Connect, eligiendo el ejercicio en la sesión; en la próxima sincronización se actualiza solo.
          </p>
        )}
      </Card>

      {(maps ?? []).length > 0 && (
        <Card title="Ejercicios ya mapeados" className="mb-6">
          <ul className="divide-y divide-line text-sm">
            {((maps ?? []) as MappingRow[]).map((m) => (
              <li key={m.source_name} className="flex items-center justify-between gap-3 py-2">
                <span>
                  <b>{m.source_name}</b> →{" "}
                  {m.catalog_name ? gym.catalog.label(m.catalog_name) : `${m.name_es ?? m.source_name} (${(m.muscle_groups ?? []).map((x, i) => `${MUSCLE_ES[x] ?? x}${i === 0 ? " principal" : ""}`).join(", ")})`}
                </span>
                <DeleteButton action={deleteMapping} id={m.source_name} />
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="Respaldo de tus datos">
        <p className="mb-3 text-sm text-muted">
          Esta base es tu fuente central: bajate una copia de vez en cuando (por ejemplo, una vez por mes). El archivo JSON tiene todo junto;
          los CSV se abren con Excel o Google Sheets. Las claves de conexión con Strava y Garmin no se incluyen. Las fotos se bajan aparte, desde Cuerpo → Fotos.
        </p>
        <a href="/api/export" className="btn-primary inline-block" download>Descargar todo (JSON)</a>
        <p className="mt-4 mb-1 text-xs text-muted">O una tabla en CSV:</p>
        <ul className="flex flex-wrap gap-2 text-sm">
          {BACKUP_TABLES.map((t) => (
            <li key={t}><a href={`/api/export?tabla=${t}`} className="rounded-md border border-line px-2 py-1 hover:border-accent/50 hover:text-accent" download>{TABLE_ES[t] ?? t}</a></li>
          ))}
        </ul>
      </Card>
    </>
  );
}
