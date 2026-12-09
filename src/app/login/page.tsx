import type { Metadata } from "next";
import { LoginForm } from "./LoginForm";
import { Logo } from "@/components/Logo";

export const metadata: Metadata = { title: "Entrar" };

export default function LoginPage() {
  return (
    <main className="grid min-h-dvh w-full place-items-center px-4">
      <div className="w-full max-w-sm rounded-2xl border border-line bg-panel p-6">
        <div className="mb-6 flex items-center gap-2">
          <Logo size="lg" />
          <span className="text-xl font-semibold tracking-tight">Training Topa</span>
        </div>
        <LoginForm />
      </div>
    </main>
  );
}
