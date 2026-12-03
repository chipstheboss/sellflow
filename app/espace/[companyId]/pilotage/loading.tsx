import { PrivateFrame } from "@/components/private-frame";

export default function Loading() {
  return <PrivateFrame title="Tableau de bord" wide>
    <p role="status" className="text-sm text-muted">Chargement des indicateurs…</p>
    <div aria-hidden className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {Array.from({ length: 12 }, (_, index) => <div key={index} className="h-24 animate-pulse rounded-2xl border border-edge bg-soft" />)}
    </div>
  </PrivateFrame>;
}
