import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Objetivos" };

export default function Page() {
  return (
    <>
      <PageHeader title="Objetivos" subtitle="Metas con fecha y seguimiento" />
      <ComingSoon stage="Etapa 5" items={["Objetivos con fecha límite (peso, % grasa, marcas, competencias)","Barra de progreso y proyección de si llegás a tiempo","Historial de objetivos cumplidos"]} />
    </>
  );
}
