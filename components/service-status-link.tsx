import Link from "next/link";

export function ServiceStatusLink() {
  return (
    <Link className="text-emerald-300 underline underline-offset-4" href="/api/health">
      Vérifier les services
    </Link>
  );
}
