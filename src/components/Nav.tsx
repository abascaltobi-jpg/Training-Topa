"use client";
// "use client" = este componente corre en el navegador, porque necesita saber
// en qué página estás para resaltar la opción del menú.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV_ITEMS } from "@/lib/nav";
import { Icon } from "./Icon";

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

/** Menú lateral: se ve en compu y tablet. */
export function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="hidden md:flex md:w-60 shrink-0 flex-col border-r border-line bg-panel px-3 py-6">
      <Link href="/" className="mb-8 flex items-center gap-2 px-3">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent font-bold text-black">R</span>
        <span className="text-lg font-semibold tracking-tight">Rendimiento</span>
      </Link>
      <nav className="flex flex-col gap-1">
        {NAV_ITEMS.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link key={item.href} href={item.href}
              className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
                active ? "bg-accent/15 text-accent" : "text-muted hover:bg-white/5 hover:text-foreground"
              }`}>
              <Icon name={item.icon} />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}

/** Barra inferior: se ve en el celular, como una app. */
export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-6 border-t border-line bg-panel/95 backdrop-blur md:hidden pb-[env(safe-area-inset-bottom)]">
      {NAV_ITEMS.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <Link key={item.href} href={item.href}
            className={`flex flex-col items-center gap-1 py-2 text-[10px] ${active ? "text-accent" : "text-muted"}`}>
            <Icon name={item.icon} />
            <span className="truncate max-w-full px-1">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
