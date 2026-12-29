import Link from "next/link";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import {
  AccountEmptyState,
  AccountSectionHeader,
  AccountSurface,
  accountTextLinkClassName,
} from "@/components/account/AccountUi";
import { BenefitGrantsList } from "@/components/account/BenefitGrantsList";
import { OrderDetail } from "@/components/account/OrderDetail";
import { ChevronLeft, PackageSearch } from "@/components/ui/icons";
import { routeParams } from "@/i18n/route-params";
import { getBuyerBenefitGrants, getBuyerOrder } from "@/lib/data/buyer";
import { formatMoney, type Order } from "@/lib/repalis/sdk";

interface OrderDetailPageProps {
  params: Promise<{
    country: string;
    locale: string;
    id: string;
  }>;
}

export default async function OrderDetailPage({
  params,
}: OrderDetailPageProps) {
  await connection();
  const { country, locale, id } = routeParams(await params);
  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "orders",
  });
  const basePath = `/${country}/${locale}`;
  const [buyerOrder, { items: allGrants }] = await Promise.all([
    getBuyerOrder(id),
    getBuyerBenefitGrants(),
  ]);
  const orderGrants = allGrants.filter((g) => g.order_id === id);

  const cur = (buyerOrder?.currency || "USD").toUpperCase();
  const order: Order | null = buyerOrder
    ? ({
        id: buyerOrder.id,
        number:
          buyerOrder.invoice_number || buyerOrder.id.slice(0, 8).toUpperCase(),
        email: "",
        completed_at: buyerOrder.created_at,
        created_at: buyerOrder.created_at,
        currency: cur,
        item_total: ((buyerOrder.subtotal_amount ?? buyerOrder.total_amount) / 100).toFixed(2),
        display_item_total: formatMoney(
          (buyerOrder.subtotal_amount ?? buyerOrder.total_amount) / 100,
          cur,
        ),
        promo_total: (-(buyerOrder.discount_amount ?? 0) / 100).toFixed(2),
        display_promo_total: formatMoney(
          (buyerOrder.discount_amount ?? 0) / 100,
          cur,
        ),
        tax_total: ((buyerOrder.tax_amount ?? 0) / 100).toFixed(2),
        display_tax_total: formatMoney((buyerOrder.tax_amount ?? 0) / 100, cur),
        total: (buyerOrder.total_amount / 100).toFixed(2),
        display_total: formatMoney(buyerOrder.total_amount / 100, cur),
        payment_status: buyerOrder.paid ? "paid" : buyerOrder.status,
        fulfillment_status: "fulfilled",
        item_count: buyerOrder.items?.length ?? 1,
        items: (buyerOrder.items ?? []).map((item) => ({
          id: item.id,
          name: item.label,
          quantity: 1,
          price: (item.amount / 100).toFixed(2),
          display_price: formatMoney(item.amount / 100, cur),
          display_total: formatMoney(item.amount / 100, cur),
          thumbnail_url: buyerOrder.product?.medias?.[0]?.public_url ?? null,
        })),
      } as unknown as Order)
    : null;

  // The history lists one row per checkout, so this id is a group's whenever
  // the basket reached several sellers — `/orders/:id` resolves either shape,
  // and the detail below renders the whole purchase from it.
  if (!order || order.completed_at === null) {
    return (
      <div className="space-y-6">
        <Link
          href={`${basePath}/account/orders`}
          className={accountTextLinkClassName}
        >
          <ChevronLeft aria-hidden="true" className="h-3.5 w-3.5" />
          {t("backToOrders")}
        </Link>
        <AccountEmptyState
          as="h1"
          icon={<PackageSearch aria-hidden="true" className="h-5 w-5" />}
          title={t("orderNotFound")}
          description={t("orderNotFoundDescription")}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <OrderDetail order={order} basePath={basePath} locale={locale} />
      {orderGrants.length > 0 && (
        <AccountSurface>
          <AccountSectionHeader
            title="Digital Benefits & License Keys"
            description="Downloads, license keys, and access granted with this order."
          />
          <div className="mt-4">
            <BenefitGrantsList grants={orderGrants} />
          </div>
        </AccountSurface>
      )}
    </div>
  );
}
