import Link from "next/link";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import {
  AccountEmptyState,
  AccountSectionHeader,
  AccountSurface,
} from "@/components/account/AccountUi";
import { OrderList } from "@/components/account/OrderList";
import { Button } from "@/components/ui/button";
import { ShoppingBag } from "@/components/ui/icons";
import { routeParams } from "@/i18n/route-params";
import { getBuyerOrders } from "@/lib/data/buyer";
import { formatMoney, type Order } from "@/lib/repalis/sdk";

interface OrdersPageProps {
  params: Promise<{ country: string; locale: string }>;
}

export default async function OrdersPage({ params }: OrdersPageProps) {
  await connection();
  const { country, locale } = routeParams(await params);
  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "orders",
  });
  const ta = await getTranslations({
    locale: locale as Locale,
    namespace: "account",
  });
  const basePath = `/${country}/${locale}`;

  const response = await getBuyerOrders(1, 50);
  const orders: Order[] = response.items.map((o) => {
    const cur = (o.currency || "USD").toUpperCase();
    return {
      id: o.id,
      number: o.invoice_number || o.id.slice(0, 8).toUpperCase(),
      completed_at: o.created_at,
      created_at: o.created_at,
      currency: cur,
      total: (o.total_amount / 100).toFixed(2),
      display_total: formatMoney(o.total_amount / 100, cur),
      payment_status: o.paid ? "paid" : o.status,
      fulfillment_status: "fulfilled",
      item_count: o.items?.length ?? 1,
      items: (o.items ?? []).map((item) => ({
        id: item.id,
        name: item.label,
        quantity: 1,
        price: (item.amount / 100).toFixed(2),
        display_price: formatMoney(item.amount / 100, cur),
      })),
    } as unknown as Order;
  });

  if (orders.length === 0) {
    return (
      <div className="space-y-6">
        <AccountSurface>
          <AccountSectionHeader
            as="h1"
            title={t("orderHistory")}
            description={ta("orderHistoryDescription")}
          />
        </AccountSurface>
        <AccountEmptyState
          icon={<ShoppingBag aria-hidden="true" className="h-5 w-5" />}
          title={t("noOrders")}
          description={t("noOrdersDescription")}
          action={
            <Button asChild>
              <Link href={`${basePath}/products`}>{t("startShopping")}</Link>
            </Button>
          }
        />
      </div>
    );
  }

  return <OrderList orders={orders} basePath={basePath} locale={locale} />;
}
