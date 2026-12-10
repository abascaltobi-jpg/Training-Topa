// Cuerpo → Fotos de progreso: subir una por semana y comparar dos fechas.
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { todayISO } from "@/lib/format";
import { CUERPO_TABS, Tabs } from "@/components/Tabs";
import { Card, PageHeader } from "@/components/ui";
import { DeleteButton } from "@/components/forms";
import { PhotoUpload } from "@/components/PhotoUpload";
import { PhotoCompare, type Photo } from "@/components/PhotoCompare";
import { deletePhoto, uploadPhoto } from "./actions";

export const metadata: Metadata = { title: "Fotos de progreso" };

export default async function FotosPage() {
  const supabase = await createClient();
  const today = todayISO();
  const { data } = await supabase.from("progress_photos").select("id, taken_on, pose, path").order("taken_on", { ascending: false });
  const rows = data ?? [];
  // Links temporales (1 hora): el bucket es privado.
  const { data: signed } = rows.length
    ? await supabase.storage.from("progreso").createSignedUrls(rows.map((r) => r.path), 3600)
    : { data: [] };
  const url = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  const photos: Photo[] = rows.flatMap((r) => (url.get(r.path) ? [{ id: r.id, date: r.taken_on, pose: r.pose, url: url.get(r.path)! }] : []));
  const lastDate = rows[0]?.taken_on as string | undefined;
  const daysAgo = lastDate ? Math.round((Date.parse(today) - Date.parse(lastDate)) / 86400e3) : null;

  return (
    <>
      <PageHeader title="Cuerpo" subtitle="Fotos de progreso: en definición, el espejo manda más que la balanza" />
      <Tabs items={CUERPO_TABS} active="/cuerpo/fotos" />
      <div className="mb-6 grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <Card title="Comparar">
          <PhotoCompare photos={photos} />
        </Card>
        <Card title="Subir foto">
          {daysAgo !== null && daysAgo >= 7 && <p className="mb-3 text-sm text-warn">▲ La última foto es de hace {daysAgo} días: toca la de esta semana.</p>}
          <PhotoUpload action={uploadPhoto} today={today} />
          <p className="mt-3 text-xs text-muted">Tip: misma hora, misma luz y mismo lugar cada semana, así la comparación es justa.</p>
        </Card>
      </div>
      <Card title={`Todas las fotos (${photos.length})`}>
        {photos.length === 0 ? (
          <p className="text-sm text-muted">Todavía no subiste fotos.</p>
        ) : (
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {photos.map((p) => (
              <li key={p.id} className="text-xs">
                <a href={p.url} target="_blank" rel="noreferrer" className="block aspect-[3/4] overflow-hidden rounded-lg bg-foreground/5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt={`${p.pose}, ${p.date}`} loading="lazy" className="h-full w-full object-cover" />
                </a>
                <div className="mt-1 flex items-center justify-between gap-1">
                  <span className="text-muted">{p.date.slice(8)}/{p.date.slice(5, 7)} · {p.pose}</span>
                  <DeleteButton action={deletePhoto} id={p.id} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
