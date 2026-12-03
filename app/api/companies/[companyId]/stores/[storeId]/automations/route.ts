import { privateApi, readJson } from "@/lib/auth/api";
import { automationSettings, saveAutomationSettings } from "@/services/automation-settings";

export const dynamic = "force-dynamic";
type Context = { params: { companyId: string; storeId: string } };

export function GET(request: Request, { params }: Context) {
  return privateApi(request, (actor) => automationSettings(actor, params.companyId, params.storeId));
}

export function PUT(request: Request, { params }: Context) {
  return privateApi(request, async (actor) => saveAutomationSettings(actor, params.companyId, params.storeId, await readJson(request)));
}
