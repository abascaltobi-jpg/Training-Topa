import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Entrenamientos" };

export default function Page() {
  return (
    <>
      <PageHeader title="Entrenamientos" subtitle="Registro, volumen, rendimiento y progreso" />
      <ComingSoon stage="Etapas 3 y 6" items={["Actividades importadas automáticamente desde Strava","Volumen semanal y mensual por deporte","Rendimiento: ritmos, potencia, frecuencia cardíaca","Carga aguda y crónica (ACWR), fatiga y forma"]} />
    </>
  );
}
