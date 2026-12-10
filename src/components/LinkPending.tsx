"use client";
// Va adentro de un <Link>: apenas lo tocás, aparece una barrita arriba de la pantalla
// mientras llega la página nueva (así se nota que respondió, aunque tarde un instante).
import { useLinkStatus } from "next/link";

export function LinkPending() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden">
      <span className="block h-full w-1/3 animate-[navbar_0.9s_ease-in-out_infinite] rounded-full bg-accent" />
    </span>
  );
}
