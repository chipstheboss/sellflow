import { OrderDetailPage } from "@/components/order-pages";
export const dynamic = "force-dynamic";
export default async function Page(
  props: {
    params: Promise<{ companyId: string; orderId: string }>; searchParams: Promise<{ created?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  return <OrderDetailPage {...params} role="MERCHANT" created={searchParams.created} />;
}
