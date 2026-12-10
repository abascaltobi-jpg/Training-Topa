"use client";
// Botón para elegir el tema: el del sistema (teléfono/compu), claro u oscuro. Se guarda en este dispositivo.
import { useSyncExternalStore } from "react";

type Mode = "sistema" | "claro" | "oscuro";
const NEXT: Record<Mode, Mode> = { sistema: "claro", claro: "oscuro", oscuro: "sistema" };
const LABEL: Record<Mode, string> = { sistema: "Tema: automático", claro: "Tema: claro", oscuro: "Tema: oscuro" };
const ICON: Record<Mode, string> = { sistema: "◐", claro: "☀", oscuro: "☾" };

export function applyTheme(m: Mode) {
  const el = document.documentElement;
  if (m === "sistema") el.removeAttribute("data-theme");
  else el.setAttribute("data-theme", m === "claro" ? "light" : "dark");
}

// El tema guardado se lee de localStorage; los botones (barra lateral y barra del celular) se avisan entre sí.
const listeners = new Set<() => void>();
const subscribe = (f: () => void) => { listeners.add(f); window.addEventListener("storage", f); return () => { listeners.delete(f); window.removeEventListener("storage", f); }; };
const read = (): Mode => (localStorage.getItem("tema") as Mode) || "sistema";

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const mode = useSyncExternalStore(subscribe, read, () => "sistema" as Mode);
  const change = () => {
    const m = NEXT[mode];
    localStorage.setItem("tema", m);
    applyTheme(m);
    listeners.forEach((f) => f());
  };
  return (
    <button type="button" onClick={change} className={`btn-ghost ${compact ? "" : "w-full text-left"}`}
      aria-label={`${LABEL[mode]}. Tocá para cambiar.`} title={LABEL[mode]}>
      <span aria-hidden className="mr-1.5">{ICON[mode]}</span>{compact ? "" : LABEL[mode]}
    </button>
  );
}

/** Se corre antes de pintar la página, para que no "parpadee" el tema equivocado. */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("tema");if(t==="claro")document.documentElement.setAttribute("data-theme","light");else if(t==="oscuro")document.documentElement.setAttribute("data-theme","dark")}catch(e){}`;
