import { OrderDetailPage } from "@/components/order-pages";
export const dynamic = "force-dynamic";
export default function Page({ params, searchParams }: {
  params: { companyId: string; orderId: string }; searchParams: { created?: string };
}) {
  return <OrderDetailPage {...params} role="MERCHANT" created={searchParams.created} />;
}
