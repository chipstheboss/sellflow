import { AccessError, requirePlatformAdmin, type Actor } from "@/lib/auth/access";
import { identityDb } from "@/repositories/identity";
import type { CompanyStatus, StorefrontApproval } from "@prisma/client";

type CompanyRow = { id: string; name: string; status: CompanyStatus; createdAt: string; storefrontApproval: StorefrontApproval };

export async function platformOverview(actor: Actor, { q = "", status = "", page }: Record<string, string | undefined> = {}) {
  requirePlatformAdmin(actor);
  if (status && status !== "ACTIVE" && status !== "SUSPENDED") throw new AccessError(400, "Statut d’entreprise invalide.");
  const search = q.trim().slice(0, 120);
  const requested = /^\d{1,8}$/.test(page ?? "") ? Math.max(1, Number(page)) : 1;
  const [row] = await identityDb().$queryRaw<{
    total: number; active: number; suspended: number; hits: number; page: number; companies: CompanyRow[];
  }[]>`
    WITH spaces AS MATERIALIZED (SELECT * FROM public.sellflow_admin_storefronts(${actor.id})),
    filtered AS MATERIALIZED (
      SELECT * FROM spaces WHERE strpos(lower(name), lower(${search})) > 0
        AND (${status} = '' OR status::text = ${status})
    ),
    matches AS (SELECT count(*)::int AS hits FROM filtered),
    paging AS (SELECT hits, least(${requested}::int, greatest(1, (hits + 19) / 20)) AS page FROM matches),
    visible AS (
      SELECT * FROM filtered ORDER BY "createdAt" DESC, id DESC
        LIMIT 20 OFFSET (SELECT (page - 1) * 20 FROM paging)
    )
    SELECT (SELECT count(*)::int FROM spaces) AS total,
      (SELECT count(*)::int FROM spaces WHERE status = 'ACTIVE') AS active,
      (SELECT count(*)::int FROM spaces WHERE status = 'SUSPENDED') AS suspended,
      paging.hits, paging.page,
      coalesce((SELECT jsonb_agg(visible ORDER BY "createdAt" DESC, id DESC) FROM visible), '[]'::jsonb) AS companies
    FROM paging`;
  return { ...row, pages: Math.max(1, Math.ceil(row.hits / 20)), search, status };
}
