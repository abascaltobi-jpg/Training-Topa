"use client";
// La fecha se calcula en tu navegador apenas carga la página, así siempre muestra el día real.
import { useEffect, useState } from "react";

export function Today() {
  const [today, setToday] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- la fecha solo existe en el navegador
    setToday(new Date().toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" }));
  }, []);
  return <span>{today ? `Hoy es ${today}` : " "}</span>;
}
