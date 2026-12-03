import { privateApi, readJson } from "@/lib/auth/api";
import { automationSettings, saveAutomationSettings } from "@/services/automation-settings";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ companyId: string; storeId: string }> };

export async function GET(request: Request, props: Context) {
  const params = await props.params;
  return privateApi(request, (actor) => automationSettings(actor, params.companyId, params.storeId));
}

export async function PUT(request: Request, props: Context) {
  const params = await props.params;
  return privateApi(request, async (actor) => saveAutomationSettings(actor, params.companyId, params.storeId, await readJson(request)));
}
