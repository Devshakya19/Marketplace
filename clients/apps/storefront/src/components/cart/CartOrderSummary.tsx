"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { IntentLink } from "@/components/navigation/IntentLink";
import { Button } from "@/components/ui/button";
import { ArrowRight, LockKeyhole } from "@/components/ui/icons";
import { useStore } from "@/contexts/StoreContext";
import { useFormatMoney } from "@/hooks/useFormatMoney";
import { useLiveFxRates } from "@/lib/hooks/use-fx-rates";
import type { Cart } from "@/lib/repalis/sdk";
import {
  formatEstimatedCombinedTotal,
  getCurrencyTotals,
} from "@/lib/utils/currency-fx";

function isPositive(amount: string | null | undefined): boolean {
  return amount != null && Number.parseFloat(amount) > 0;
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
  const { currency: marketCurrency } = useStore();
  const formatMoney = useFormatMoney();
  const currencyTotals = getCurrencyTotals(cart.items);
  const hasMultipleCurrencies = currencyTotals.length > 1;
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
      <section className="rounded-2xl border border-border/80 bg-muted/20 p-6 sm:p-7">
        <h2 className="text-lg font-medium tracking-tight text-foreground">
          {tc("orderSummary")}
        </h2>

        <dl className="mt-5 space-y-2.5 text-sm text-muted-foreground">
          <div className="flex items-center justify-between gap-4">
            <dt>{tc("subtotal")}</dt>
            <dd className="text-right font-medium text-foreground tabular-nums">
              {currencyTotals.length > 0
                ? currencyTotals.map((ct) => ct.formatted).join(" + ")
                : formatMoney(cart.item_total, cart.currency)}
            </dd>
          </div>
          {hasDiscount && (
            <div className="flex items-center justify-between gap-4">
              <dt>{tc("discount")}</dt>
              <dd className="font-medium text-emerald-600 tabular-nums">
                {formatMoney(cart.discount_total, cart.currency)}
              </dd>
            </div>
          )}
          {isPositive(cart.tax_total) && (
            <div className="flex items-center justify-between gap-4">
              <dt>{tc("tax")}</dt>
              <dd className="text-right font-medium text-foreground tabular-nums">
                {formatMoney(cart.tax_total, cart.currency)}
              </dd>
            </div>
          )}
        </dl>

        <dl className="mt-5 space-y-3 border-t border-border/70 pt-4">
          <div className="flex items-center justify-between gap-4">
            <dt className="text-base font-medium text-foreground">
              {tc("total")}
            </dt>
            <dd className="text-right text-base font-semibold text-foreground tabular-nums">
              {hasMultipleCurrencies
                ? estimatedCombined
                  ? `≈ ${estimatedCombined.formatted} ${estimatedCombined.targetCurrency}`
                  : currencyTotals.map((ct) => ct.formatted).join(" + ")
                : currencyTotals[0]?.formatted ??
                  formatMoney(cart.total, cart.currency)}
            </dd>
          </div>
          {hasMultipleCurrencies && (
            <p className="text-xs leading-relaxed text-muted-foreground">
              Estimated using live FX rates in {marketCurrency}. Each seller
              settles in their own currency at checkout.
            </p>
          )}
          {isPositive(cart.gift_card_total) && (
            <div className="flex items-center justify-between gap-4 text-sm text-foreground">
              <dt>{t("giftCard")}</dt>
              <dd className="tabular-nums">
                -{formatMoney(cart.gift_card_total, cart.currency)}
              </dd>
            </div>
          )}
          {isPositive(cart.store_credit_total) && (
            <div className="flex items-center justify-between gap-4 text-sm text-foreground">
              <dt>{t("storeCredit")}</dt>
              <dd className="tabular-nums">
                -{formatMoney(cart.store_credit_total, cart.currency)}
              </dd>
            </div>
          )}
          {showAmountDue && (
            <div className="flex items-center justify-between gap-4 border-t border-border/70 pt-4">
              <dt className="text-base font-medium text-foreground">
                {t("amountDue")}
              </dt>
              <dd className="text-base font-semibold text-foreground tabular-nums">
                {formatMoney(cart.amount_due, cart.currency)}
              </dd>
            </div>
          )}
        </dl>

        <Button
          className="mt-6 h-11 w-full rounded-full text-sm font-medium normal-case"
          asChild
        >
          <Link href={`${basePath}/checkout/${cart.id}`}>
            <span>{t("proceedToCheckout")}</span>
            <ArrowRight aria-hidden="true" className="size-4.5" />
          </Link>
        </Button>

        <div className="mt-4 flex flex-col items-center gap-3 text-xs text-muted-foreground">
          <IntentLink
            href={`${basePath}/products`}
            className="font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            {tc("continueShopping")}
          </IntentLink>
          <span className="inline-flex items-center gap-1.5">
            <LockKeyhole aria-hidden="true" className="size-3.5" />
            {t("secureCheckout")}
          </span>
        </div>
      </section>
    </aside>
  );
}
