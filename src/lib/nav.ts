// Lista única de secciones del menú. Si agregamos una sección nueva, se agrega acá
// y aparece sola en el menú de escritorio y en el del celular.
export type NavItem = {
  href: string;
  label: string;
  icon: "home" | "run" | "food" | "body" | "calendar" | "target" | "report" | "trend";
  description: string;
  /** false = no va en la barra inferior del celular (se llega desde otras pantallas). */
  mobile?: boolean;
};

export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Hoy", icon: "home", description: "Cómo estás hoy y qué te toca" },
  { href: "/entrenamientos", label: "Entrenamiento", icon: "run", description: "Fuerza, cardio y carga" },
  { href: "/alimentacion", label: "Nutrición", icon: "food", description: "Comidas, calorías y macronutrientes" },
  { href: "/cuerpo", label: "Cuerpo", icon: "body", description: "Pesajes, antropometría y recuperación" },
  { href: "/progreso", label: "Progreso", icon: "trend", description: "Proyección, progresión y objetivos" },
  { href: "/calendario", label: "Calendario", icon: "calendar", description: "Qué te toca entrenar cada día", mobile: false },
  { href: "/objetivos", label: "Objetivos", icon: "target", description: "Metas con fecha y seguimiento", mobile: false },
  { href: "/informe", label: "Informe", icon: "report", description: "Resumen de la semana con conclusiones", mobile: false },
];
