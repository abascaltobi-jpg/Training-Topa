"use client";
// "use client" = este componente corre en el navegador, porque necesita saber
// en qué página estás para resaltar la opción del menú.

import { Suspense } from "react";
import Link from "next/link";
import { LinkPending } from "./LinkPending";
import { usePathname } from "next/navigation";
import { NAV_ITEMS } from "@/lib/nav";
import { Icon } from "./Icon";
import { Logo } from "./Logo";
import { signOut } from "@/app/login/actions";
import { ThemeToggle } from "./ThemeToggle";

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

// Las páginas con un dato en la dirección (ej. /entrenamientos/gimnasio/123) se arman al momento:
// mientras tanto el menú se muestra sin resaltar (fallback) y enseguida se marca la sección actual.

/** Menú lateral: se ve en compu y tablet. */
export function Sidebar() {
  return <Suspense fallback={<SidebarView pathname="" />}><SidebarLive /></Suspense>;
}
function SidebarLive() {
  return <SidebarView pathname={usePathname()} />;
}
function SidebarView({ pathname }: { pathname: string }) {
  return (
    <aside className="print:hidden hidden md:flex md:w-60 shrink-0 flex-col border-r border-line bg-panel px-3 py-6">
      <Link href="/" className="mb-8 flex items-center gap-2 px-3">
        <Logo />
        <span className="text-lg font-semibold tracking-tight">Training Topa</span>
      <LinkPending /></Link>
      <nav className="flex flex-col gap-1">
        {NAV_ITEMS.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link key={item.href} href={item.href}
              className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
                active ? "bg-accent/15 text-accent" : "text-muted hover:bg-foreground/5 hover:text-foreground"
              }`}>
              <Icon name={item.icon} />
              {item.label}
            <LinkPending /></Link>
          );
        })}
      </nav>
      <div className="mt-auto px-1">
        <Link href="/ajustes" className={`btn-ghost block w-full text-left ${pathname.startsWith("/ajustes") ? "text-accent" : ""}`}>
          <span aria-hidden className="mr-1.5">⚙</span>Ajustes y respaldo
        <LinkPending /></Link>
        <ThemeToggle />
      </div>
      <form action={signOut} className="px-1">
        <button className="btn-ghost w-full text-left">Cerrar sesión</button>
      </form>
    </aside>
  );
}

/** Barra inferior: se ve en el celular, como una app. */
export function BottomNav() {
  return <Suspense fallback={<BottomNavView pathname="" />}><BottomNavLive /></Suspense>;
}
function BottomNavLive() {
  return <BottomNavView pathname={usePathname()} />;
}
function BottomNavView({ pathname }: { pathname: string }) {
  return (
    <nav className="print:hidden fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 border-t border-line bg-panel/95 backdrop-blur md:hidden pb-[env(safe-area-inset-bottom)]">
      {NAV_ITEMS.filter((i) => i.mobile !== false).map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <Link key={item.href} href={item.href}
            className={`flex flex-col items-center gap-1 py-2 text-[11px] ${active ? "text-accent" : "text-muted"}`}>
            <Icon name={item.icon} />
            <span className="truncate max-w-full px-1">{item.label}</span>
          <LinkPending /></Link>
        );
      })}
    </nav>
  );
}

/** Barra superior en el celular: logo + cerrar sesión. */
export function MobileTopBar() {
  return (
    <header className="print:hidden flex items-center justify-between border-b border-line px-4 py-2 md:hidden">
      <Link href="/" className="flex items-center gap-2">
        <Logo size="sm" />
        <span className="font-semibold tracking-tight">Training Topa</span>
      <LinkPending /></Link>
      <div className="flex items-center">
        <Link href="/ajustes" className="btn-ghost" aria-label="Ajustes y respaldo" title="Ajustes y respaldo">⚙<LinkPending /></Link>
        <ThemeToggle compact />
        <form action={signOut}>
          <button className="btn-ghost">Salir</button>
        </form>
      </div>
    </header>
  );
}
