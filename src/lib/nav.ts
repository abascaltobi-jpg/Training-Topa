// Lista única de secciones del menú. Si agregamos una sección nueva, se agrega acá
// y aparece sola en el menú de escritorio y en el del celular.
export type NavItem = {
  href: string;
  label: string;
  icon: "home" | "run" | "food" | "body" | "calendar" | "target" | "report";
  description: string;
};

export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Panel", icon: "home", description: "Resumen general de tu estado" },
  { href: "/entrenamientos", label: "Entrenamientos", icon: "run", description: "Registro, volumen, rendimiento y progreso" },
  { href: "/alimentacion", label: "Alimentación", icon: "food", description: "Comidas, calorías y macronutrientes" },
  { href: "/cuerpo", label: "Cuerpo", icon: "body", description: "Pesajes, antropometría y recuperación" },
  { href: "/calendario", label: "Calendario", icon: "calendar", description: "Qué te toca entrenar cada día" },
  { href: "/objetivos", label: "Objetivos", icon: "target", description: "Metas con fecha y seguimiento" },
  { href: "/informe", label: "Informe", icon: "report", description: "Resumen de la semana con conclusiones" },
];
