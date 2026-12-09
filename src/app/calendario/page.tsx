import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Calendario" };

export default function Page() {
  return (
    <>
      <PageHeader title="Calendario" subtitle="Qué te toca entrenar cada día" />
      <ComingSoon stage="Etapa 5" items={["Rutinas que se van actualizando","Vista semanal y mensual","Comparación entre lo planificado y lo realizado"]} />
    </>
  );
}
