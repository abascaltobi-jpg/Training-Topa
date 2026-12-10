// Pantalla que aparece cuando conectás Training Topa desde Claude: vos decidís si le das acceso.
import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { OAuthAuthorizationDetails } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { Logo } from "@/components/Logo";
import { decide } from "./actions";

export const metadata: Metadata = { title: "Conectar con Claude" };

/** Solo aceptamos devolver el permiso a Claude (claude.ai / claude.com). */
function trusted(uri: string) {
  try {
    const u = new URL(uri);
    return u.protocol === "https:" && /(^|\.)claude\.(ai|com)$/.test(u.hostname);
  } catch { return false; }
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh w-full place-items-center px-4">
      <div className="w-full max-w-md rounded-2xl border border-line bg-panel p-6">
        <div className="mb-5 flex items-center gap-2">
          <Logo size="lg" />
          <span className="text-xl font-semibold tracking-tight">Training Topa</span>
        </div>
        {children}
      </div>
    </main>
  );
}

async function Consent(props: PageProps<"/oauth/consent">) {
  const sp = await props.searchParams;
  const id = typeof sp.authorization_id === "string" ? sp.authorization_id : "";
  const supabase = await createClient();
  if (!id) return <Shell><p className="text-sm text-muted">Falta el pedido de conexión. Volvé a intentarlo desde Claude.</p></Shell>;

  const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(id);
  if (error || !data) {
    return <Shell><p className="text-sm text-red-400">Este pedido de conexión venció o no es válido. Volvé a conectar desde Claude.</p></Shell>;
  }
  // Si ya lo habías aprobado antes, Supabase devuelve directamente a dónde volver
  if (!("authorization_id" in data)) redirect(data.redirect_url);
  const d = data as OAuthAuthorizationDetails;

  const ok = trusted(d.redirect_uri);
  return (
    <Shell>
      <h1 className="mb-2 text-lg font-medium">¿Conectar con {d.client.name || "esta app"}?</h1>
      {ok ? (
        <>
          <p className="mb-4 text-sm text-muted">
            Claude va a poder <b className="text-foreground">leer</b> tus entrenamientos, gimnasio, recuperación, comidas, peso y plan,
            y <b className="text-foreground">cargar o editar</b> comidas, pesajes, rutinas, fases y objetivos. Siempre te muestra qué va a guardar antes de hacerlo.
          </p>
          <p className="mb-5 text-xs text-muted">
            Cuenta: {d.user.email}. Lo podés desconectar cuando quieras desde la configuración de conectores de Claude.
          </p>
          {sp.error && <p role="alert" className="mb-3 text-sm text-red-400">No se pudo completar. Probá de nuevo.</p>}
          <form action={decide} className="flex gap-2">
            <input type="hidden" name="authorization_id" value={d.authorization_id} />
            <button name="decision" value="approve" className="btn-primary flex-1">Permitir</button>
            <button name="decision" value="deny" className="btn-ghost flex-1 border border-line">Cancelar</button>
          </form>
        </>
      ) : (
        <>
          <p className="mb-4 text-sm text-red-400">
            Este pedido no viene de Claude (quiere volver a {new URL(d.redirect_uri).hostname}), así que no se puede aprobar.
            Si no lo pediste vos, cerrá esta página.
          </p>
          <form action={decide}>
            <input type="hidden" name="authorization_id" value={d.authorization_id} />
            <button name="decision" value="deny" className="btn-ghost border border-line">Rechazar</button>
          </form>
        </>
      )}
    </Shell>
  );
}

export default function ConsentPage(props: PageProps<"/oauth/consent">) {
  return (
    <Suspense fallback={<Shell><p className="text-sm text-muted">Cargando…</p></Shell>}>
      <Consent {...props} />
    </Suspense>
  );
}
