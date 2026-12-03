import { privateApi } from "@/lib/auth/api";
import { customerList } from "@/services/order-access";

export const dynamic = "force-dynamic";

export async function GET(request: Request, props: { params: Promise<{ companyId: string }> }) {
  const params = await props.params;
  return privateApi(request, (actor) => customerList(actor, params.companyId));
}
