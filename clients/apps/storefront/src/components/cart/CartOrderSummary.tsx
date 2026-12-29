"use client";

import type { Cart } from "@/lib/repalis/sdk";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { IntentLink } from "@/components/navigation/IntentLink";
import { Button } from "@/components/ui/button";
import { useStore } from "@/contexts/StoreContext";
import { useFormatMoney } from "@/hooks/useFormatMoney";
import {
  formatEstimatedCombinedTotal,
  getCurrencyTotals,
  groupCartItemsBySeller,
} from "@/lib/utils/currency-fx";
import { useLiveFxRates } from "@/lib/hooks/use-fx-rates";

const ExpressCheckoutButton = dynamic(
  () =>
    import("@/components/checkout/ExpressCheckoutButton").then((m) => ({
      default: m.ExpressCheckoutButton,
    })),
  { ssr: false },
);

const LINK_CLASS =
  "underline decoration-1 underline-offset-4 transition hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

function isPositive(amount: string | null | undefined): boolean {
  return Number.parseFloat(amount ?? "0") > 0;
}

export function CartOrderSummary({
  cart,
  basePath,
}: {
  cart: Cart;
  basePath: string;
}) {
  const t = useTranslations("cart");
  const tc = useTranslations("common");
  const tp = useTranslations("policies");
  const { currency: marketCurrency } = useStore();
  const formatMoney = useFormatMoney();
  const [expressProcessing, setExpressProcessing] = useState(false);
  const sellerGroups = groupCartItemsBySeller(cart.items);
  const currencyTotals = getCurrencyTotals(cart.items);
  const hasMultipleCurrencies = currencyTotals.length > 1;
  const hasMultipleSellers = sellerGroups.length > 1;
  const fxRates = useLiveFxRates();
  const estimatedCombined = formatEstimatedCombinedTotal(
    cart.items,
    marketCurrency || "INR",
    fxRates,
  );
  const hasDiscount =
    cart.discount_total != null && Number.parseFloat(cart.discount_total) < 0;
  const showAmountDue =
    cart.amount_due != null &&
    cart.amount_due !== cart.total &&
    isPositive(cart.amount_due);

  return (
    <aside className="lg:sticky lg:top-24 lg:self-start">
      <section className="rounded-none border border-border bg-background p-6 sm:p-8">
        <h2 className="text-xl font-light tracking-tight text-foreground">
          {tc("orderSummary")}
        </h2>

        <dl className="mt-6 space-y-3 text-body font-light text-muted-foreground">
          <div className="flex items-center justify-between gap-4">
            <dt>{tc("subtotal")}</dt>
            <dd className="text-right text-foreground tabular-nums">
              {currencyTotals.length > 0
                ? currencyTotals.map((ct) => ct.formatted).join(" + ")
                : formatMoney(cart.item_total, cart.currency)}
            </dd>
          </div>
          {hasDiscount && (
            <div className="flex items-center justify-between gap-4 text-foreground">
              <dt>{tc("discount")}</dt>
              <dd>{formatMoney(cart.discount_total, cart.currency)}</dd>
            </div>
          )}
          <div className="flex items-center justify-between gap-4">
            <dt>{tc("shipping")}</dt>
            <dd className="text-right">
              {isPositive(cart.delivery_total)
                ? formatMoney(cart.delivery_total, cart.currency)
                : t("shippingCalculatedAtCheckout")}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt>{tc("tax")}</dt>
            <dd className="text-right">
              {isPositive(cart.tax_total)
                ? formatMoney(cart.tax_total, cart.currency)
                : t("shippingCalculatedAtCheckout")}
            </dd>
          </div>
        </dl>

        <dl className="mt-6 space-y-3 border-t border-border pt-5">
          <div className="flex items-center justify-between gap-4">
            <dt className="text-body font-normal text-foreground">
              {tc("total")}
            </dt>
            <dd className="text-right text-body font-normal text-foreground tabular-nums">
              {hasMultipleCurrencies
                ? estimatedCombined
                  ? `≈ ${estimatedCombined.formatted} ${estimatedCombined.targetCurrency}`
                  : currencyTotals.map((ct) => ct.formatted).join(" + ")
                : currencyTotals[0]?.formatted ??
                  formatMoney(cart.total, cart.currency)}
            </dd>
          </div>
          {hasMultipleCurrencies && (
            <p className="text-xs font-light text-muted-foreground">
              Estimated combined total in {marketCurrency}. Each seller checks
              out in their own currency.
            </p>
          )}
          {isPositive(cart.gift_card_total) && (
            <div className="flex items-center justify-between gap-4 text-body font-light text-foreground">
              <dt>{t("giftCard")}</dt>
              <dd>-{formatMoney(cart.gift_card_total, cart.currency)}</dd>
            </div>
          )}
          {isPositive(cart.store_credit_total) && (
            <div className="flex items-center justify-between gap-4 text-body font-light text-foreground">
              <dt>{t("storeCredit")}</dt>
              <dd>-{formatMoney(cart.store_credit_total, cart.currency)}</dd>
            </div>
          )}
          {showAmountDue && (
            <div className="flex items-center justify-between gap-4 border-t border-border pt-5">
              <dt className="text-body font-normal text-foreground">
                {t("amountDue")}
              </dt>
              <dd className="text-body font-normal text-foreground">
                {formatMoney(cart.amount_due, cart.currency)}
              </dd>
            </div>
          )}
        </dl>

        {isPositive(cart.total) && (
          <div className="mt-7">
            <ExpressCheckoutButton
              cart={cart}
              basePath={basePath}
              onComplete={() => {}}
              onProcessingChange={setExpressProcessing}
            />
          </div>
        )}
        {!expressProcessing && (
          <>
            {hasMultipleSellers ? (
              <div className="mt-7 space-y-2.5">
                {sellerGroups.map((group) => (
                  <Button
                    key={group.sellerKey}
                    className="w-full justify-between"
                    asChild
                  >
                    <Link
                      href={`${basePath}/checkout/direct?product=${encodeURIComponent(group.primaryProductId)}&from_cart=1`}
                    >
                      <span className="truncate">
                        Checkout {group.sellerName}
                      </span>
                      <span className="shrink-0 tabular-nums">
                        {group.currencyTotals
                          .map((ct) => ct.formatted)
                          .join(" + ")}
                      </span>
                    </Link>
                  </Button>
                ))}
              </div>
            ) : (
              <Button className="mt-7 w-full" asChild>
                <Link href={`${basePath}/checkout/${cart.id}`}>
                  {t("proceedToCheckout")}
                </Link>
              </Button>
            )}
            <IntentLink
              href={`${basePath}/products`}
              className="mt-3 inline-flex w-full justify-center text-center text-sm font-light text-muted-foreground underline decoration-1 underline-offset-4 transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              {tc("continueShopping")}
            </IntentLink>
          </>
        )}

        <div className="mt-7 border-t border-border pt-5">
          <p className="text-sm font-light text-muted-foreground">
            {t("shippingNote")}
          </p>
          <div className="mt-4 grid gap-3 text-sm font-light text-foreground sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <IntentLink
              href={`${basePath}/policies/shipping-policy`}
              className={LINK_CLASS}
            >
              {tp("shippingPolicy")}
            </IntentLink>
            <IntentLink
              href={`${basePath}/policies/returns-policy`}
              className={LINK_CLASS}
            >
              {tp("returnsPolicy")}
            </IntentLink>
          </div>
        </div>
      </section>
    </aside>
  );
}
