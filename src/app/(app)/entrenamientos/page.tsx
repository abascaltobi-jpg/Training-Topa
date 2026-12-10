// Entrenamiento se divide en Fuerza y Cardio (nunca mezclados). Esta dirección lleva a Fuerza,
// salvo que venga de conectar Strava (?strava=…), que lleva a Cardio para mostrar el resultado.
import { redirect } from "next/navigation";

export default async function EntrenamientosPage(props: PageProps<"/entrenamientos">) {
  const sp = await props.searchParams;
  if (typeof sp.strava === "string") redirect(`/entrenamientos/cardio?strava=${encodeURIComponent(sp.strava)}`);
  redirect("/entrenamientos/gimnasio");
}
