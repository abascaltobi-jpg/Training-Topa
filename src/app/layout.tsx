// El "layout" es el marco que envuelve todas las páginas: menú + área de contenido.
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Sidebar, BottomNav } from "@/components/Nav";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Rendimiento", template: "%s · Rendimiento" },
  description: "Seguimiento de entrenamiento, alimentación y evolución física.",
};

export const viewport: Viewport = { themeColor: "#0b0d10" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-AR" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full">
        <Sidebar />
        <main className="flex-1 px-4 pb-24 pt-6 md:px-10 md:pb-10 md:pt-10">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
        <BottomNav />
      </body>
    </html>
  );
}
