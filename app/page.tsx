import { ServiceStatusLink } from "@/components/service-status-link";
import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-start justify-center gap-6 px-8">
      <h1 className="text-5xl font-semibold tracking-tight">SellFlow</h1>
      <p className="text-lg text-slate-300">Gestion des commandes avec paiement à la livraison.</p>
      <Link className="primary-button" href="/connexion">Se connecter</Link>
      <ServiceStatusLink />
    </main>
  );
}
