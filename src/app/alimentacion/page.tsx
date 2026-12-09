import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Alimentación" };

export default function Page() {
  return (
    <>
      <PageHeader title="Alimentación" subtitle="Comidas, calorías y macronutrientes" />
      <ComingSoon stage="Etapa 2" items={["Carga de comidas del día","Calorías y macronutrientes (proteínas, carbohidratos, grasas)","Gráficos de evolución y comparación con tus objetivos"]} />
    </>
  );
}
