import { OrdersListPage } from "@/components/order-pages";
export const dynamic = "force-dynamic";
export default function Page({ params, searchParams }: {
  params: { companyId: string }; searchParams: Record<string, string | string[] | undefined>;
}) {
  return <OrdersListPage companyId={params.companyId} role="MERCHANT" query={searchParams} />;
}
