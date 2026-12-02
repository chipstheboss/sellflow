import Link from "next/link";
import { redirect } from "next/navigation";
import { PrivateFrame } from "@/components/private-frame";
import { membershipsFor, privatePage, rolePath } from "@/lib/auth/access";

export const dynamic = "force-dynamic";
export default async function Workspaces() {
  const memberships = await privatePage("/espaces", async (actor) => {
    if (actor.isPlatformAdmin) redirect("/administration");
    return membershipsFor(actor);
  });
  if (!memberships.length) redirect("/demarrage");
  return (
    <PrivateFrame title="Vos espaces">
      <ul className="space-list">
        {memberships.map((item) => (
          <li key={item.companyId}>
            <strong>{item.name}</strong>
            {item.active && item.status === "ACTIVE"
              ? <Link href={rolePath(item.companyId, item.role)}>{item.role === "MERCHANT" ? "Espace commerçant" : "Espace agent"}</Link>
              : <span>{item.active ? "Espace suspendu" : "Accès désactivé"}</span>}
          </li>
        ))}
      </ul>
    </PrivateFrame>
  );
}
