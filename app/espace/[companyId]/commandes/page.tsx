import { OrdersListPage } from "@/components/order-pages";
export const dynamic = "force-dynamic";
export default async function Page(
  props: {
    params: Promise<{ companyId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>>;
  }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  return <OrdersListPage companyId={params.companyId} role="MERCHANT" query={searchParams} />;
}
