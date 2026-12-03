import Link from "next/link";

export function ServiceStatusLink() {
  return (
    <Link className="text-accent underline underline-offset-4" href="/api/health">
      Vérifier les services
    </Link>
  );
}
