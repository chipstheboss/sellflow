import { privateApi } from "@/lib/auth/api";
import { customerTracking } from "@/services/customer-tracking";

export async function GET(request: Request, { params }: { params: Promise<{ reference: string }> }) {
  const { reference } = await params;
  return privateApi(request, (actor) => customerTracking(actor, reference));
}
