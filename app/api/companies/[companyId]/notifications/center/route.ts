import { privateApi, readJson } from "@/lib/auth/api";
import { notificationCenter, readNotifications } from "@/services/notifications";

export const dynamic = "force-dynamic";

export async function GET(request: Request, props: { params: Promise<{ companyId: string }> }) {
  const params = await props.params;
  return privateApi(request, (actor) => notificationCenter(actor, params.companyId, Object.fromEntries(new URL(request.url).searchParams)));
}

export async function PATCH(request: Request, props: { params: Promise<{ companyId: string }> }) {
  const params = await props.params;
  return privateApi(request, async (actor) => readNotifications(actor, params.companyId, await readJson(request)));
}
