export function PageSkeleton() {
  return <section className="private-content page-skeleton" aria-label="Chargement" aria-busy="true">
    <p role="status" className="sr-only">Chargement de la page…</p>
    <div className="skeleton-line h-8 w-56 max-w-full" aria-hidden="true" />
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4" aria-hidden="true">
      {Array.from({ length: 4 }, (_, index) => <div key={index} className="skeleton-line h-24" />)}
    </div>
    <div className="skeleton-line h-60" aria-hidden="true" />
  </section>;
}
