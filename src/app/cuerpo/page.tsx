import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Cuerpo" };

export default function Page() {
  return (
    <>
      <PageHeader title="Cuerpo" subtitle="Pesajes, antropometría y recuperación" />
      <ComingSoon stage="Etapas 2 y 4" items={["Carga manual de pesajes de tu balanza","Estudios antropométricos: pliegues, perímetros, % grasa, masa muscular","Sueño, HRV, Body Battery y FC en reposo (Garmin)","Gráficos de evolución y tendencias"]} />
    </>
  );
}
