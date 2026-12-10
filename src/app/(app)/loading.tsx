// Lo que se ve durante el instante en que se cargan tus datos (un "esqueleto" gris).
export default function Loading() {
  return (
    <div className="animate-pulse" aria-busy="true" aria-label="Cargando">
      <div className="mb-2 h-8 w-48 rounded bg-foreground/5" />
      <div className="mb-6 h-4 w-72 rounded bg-foreground/5" />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <div key={i} className="h-24 rounded-xl bg-panel" />)}
      </div>
      <div className="h-64 rounded-xl bg-panel" />
    </div>
  );
}
