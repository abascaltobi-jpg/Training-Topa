import type { NavItem } from "@/lib/nav";

// Íconos dibujados a mano en SVG (así no dependemos de ninguna librería externa).
const PATHS: Record<NavItem["icon"], string> = {
  home: "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  run: "M13 4a2 2 0 1 0 4 0 2 2 0 0 0-4 0M7 21l3-6 3 2v5M10 15l1-5 4 3h4M11 10l-3 1-2 4",
  food: "M7 3v8a2 2 0 0 0 2 2v8M11 3v8M5 3v8M17 21V3c-2 1-3 4-3 8h3",
  body: "M12 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4M5 9h14M12 9v6M9 22l3-7 3 7",
  calendar: "M4 6h16v15H4zM4 10h16M8 3v4M16 3v4",
  target: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10M12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2",
  trend: "M3 17l6-6 4 4 8-8M15 7h6v6",
  report: "M6 3h9l4 4v14H6zM14 3v5h5M9 17v-3M12 17v-6M15 17v-4",
};

export function Icon({ name, className = "h-5 w-5" }: { name: NavItem["icon"]; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
