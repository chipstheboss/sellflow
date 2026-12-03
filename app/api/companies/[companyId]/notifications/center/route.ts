import { privateApi, readJson } from "@/lib/auth/api";
import { notificationCenter, readNotifications } from "@/services/notifications";

export const dynamic = "force-dynamic";

export function GET(request: Request, { params }: { params: { companyId: string } }) {
  return privateApi(request, (actor) => notificationCenter(actor, params.companyId, Object.fromEntries(new URL(request.url).searchParams)));
}

export function PATCH(request: Request, { params }: { params: { companyId: string } }) {
  return privateApi(request, async (actor) => readNotifications(actor, params.companyId, await readJson(request)));
}
