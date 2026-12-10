import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "./LoginForm";
import { Logo } from "@/components/Logo";

export const metadata: Metadata = { title: "Entrar" };

/** Lee a qué página volver después de entrar (ej. la de conectar con Claude). */
async function WithNext({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { next } = await searchParams;
  const n = typeof next === "string" ? next : "";
  return (
    <>
      {n.startsWith("/oauth/") && (
        <p className="mb-4 text-sm text-muted">Entrá con tu cuenta para conectar Training Topa con Claude.</p>
      )}
      <LoginForm next={n} />
    </>
  );
}

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <main className="grid min-h-dvh w-full place-items-center px-4">
      <div className="w-full max-w-sm rounded-2xl border border-line bg-panel p-6">
        <div className="mb-6 flex items-center gap-2">
          <Logo size="lg" />
          <span className="text-xl font-semibold tracking-tight">Training Topa</span>
        </div>
        <Suspense fallback={<LoginForm />}>
          <WithNext searchParams={props.searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
