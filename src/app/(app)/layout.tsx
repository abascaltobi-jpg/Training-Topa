// Marco de las páginas privadas: menú + contenido. El login queda afuera de este marco.
import { Sidebar, BottomNav, MobileTopBar } from "@/components/Nav";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileTopBar />
        <main className="flex-1 px-4 pb-24 pt-4 md:px-10 md:pb-10 md:pt-10">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>
      <BottomNav />
    </>
  );
}
