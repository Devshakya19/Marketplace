"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { CartLineItemOptions } from "@/components/cart/CartLineItemOptions";
import { CartPrice } from "@/components/cart/CartPrice";
import { LineItemGiftCardDetails } from "@/components/gift-cards/LineItemGiftCardDetails";
import { IntentLink } from "@/components/navigation/IntentLink";
import { Button } from "@/components/ui/button";
import {
  ArrowRight,
  LockKeyhole,
  ShoppingBag,
  Trash2,
  X,
} from "@/components/ui/icons";
import { ProductImage } from "@/components/ui/product-image";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useCart } from "@/contexts/CartContext";
import { useStore } from "@/contexts/StoreContext";
import { useFormatMoney } from "@/hooks/useFormatMoney";
import { useOpenOnceMounted } from "@/hooks/useLazyOverlay";
import { trackRemoveFromCart, trackViewCart } from "@/lib/analytics/gtm";
import { useLiveFxRates } from "@/lib/hooks/use-fx-rates";
import {
  formatEstimatedCombinedTotal,
  getCurrencyTotals,
} from "@/lib/utils/currency-fx";
import { extractBasePath } from "@/lib/utils/path";

/** The slide-over cart drawer. Rendered through `CartDrawer`. */
export function CartDrawerSheet() {
  const {
    cart,
    loading,
    updating,
    isOpen,
    closeCart,
    markCartShown,
    removeItem,
    itemCount,
  } = useCart();
  const t = useTranslations("cart");
  const tc = useTranslations("common");
  const { currency: marketCurrency } = useStore();
  const formatMoney = useFormatMoney();
  const pathname = usePathname();
  const basePath = extractBasePath(pathname);
  const sheetOpen = useOpenOnceMounted(isOpen);
  const viewCartFiredRef = useRef(false);

  useEffect(() => {
    if (sheetOpen && cart) markCartShown();
  }, [sheetOpen, cart, markCartShown]);

  useEffect(() => {
    if (
      isOpen &&
      cart &&
      cart.total_quantity > 0 &&
      !viewCartFiredRef.current
    ) {
      trackViewCart(cart);
      viewCartFiredRef.current = true;
    }
    if (!isOpen) {
      viewCartFiredRef.current = false;
    }
  }, [isOpen, cart]);

  const lineItems = cart?.items || [];
  const isEmpty = lineItems.length === 0;
  const currencyTotals = getCurrencyTotals(lineItems);
  const hasMultipleCurrencies = currencyTotals.length > 1;
  const fxRates = useLiveFxRates();
  const estimatedCombined = formatEstimatedCombinedTotal(
    lineItems,
    marketCurrency || "INR",
    fxRates,
  );
  const hasDiscount =
    cart?.discount_total != null && parseFloat(cart.discount_total) < 0;

  return (
    <Sheet
      open={sheetOpen}
      onOpenChange={(open) => {
        if (!open) {
          closeCart();
        }
      }}
    >
      <SheetContent
        side="right"
        className="gap-0 overflow-hidden rounded-none border-l border-border/80 bg-background p-0 text-sm font-normal text-foreground shadow-2xl outline-none data-[side=right]:w-full data-[side=right]:max-w-[440px] data-[side=right]:sm:max-w-[460px] max-lg:landscape:min-h-0"
        overlayClassName="bg-black/40 backdrop-blur-[2px]"
        showCloseButton={false}
        aria-describedby={undefined}
        onEscapeKeyDown={(event) => {
          if (
            event.target instanceof Element &&
            event.target.closest("[data-quantity-editing]")
          ) {
            event.preventDefault();
          }
        }}
      >
        <SheetHeader className="relative block shrink-0 gap-0 border-b border-border/80 bg-background px-5 py-4 sm:px-6 sm:py-5">
          <div className="flex items-center justify-between gap-3">
            <SheetTitle className="flex min-w-0 items-center gap-2.5">
              <span className="text-lg font-medium tracking-tight text-foreground sm:text-xl">
                {t("cart")}
              </span>
              {!loading && itemCount > 0 && (
                <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
                  {t("itemCount", { count: itemCount })}
                </span>
              )}
            </SheetTitle>
            <SheetClose
              aria-label={t("closeCart")}
              className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50"
            >
              <X aria-hidden="true" className="size-4.5" />
            </SheetClose>
          </div>
        </SheetHeader>

        <div className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6">
            {loading ? (
              <div className="space-y-4 py-2">
                {[0, 1].map((idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-3.5 rounded-2xl border border-border/60 p-3.5"
                  >
                    <div className="size-16 shrink-0 animate-pulse rounded-xl bg-muted" />
                    <div className="flex-1 space-y-2">
                      <div className="h-4 w-2/3 animate-pulse rounded bg-muted" />
                      <div className="h-3 w-1/3 animate-pulse rounded bg-muted" />
                    </div>
                  </div>
                ))}
              </div>
            ) : isEmpty ? (
              <div className="flex min-h-full flex-col items-center justify-center px-4 py-16 text-center">
                <div className="flex size-14 items-center justify-center rounded-2xl border border-border/70 bg-muted/50 text-muted-foreground">
                  <ShoppingBag aria-hidden="true" className="size-6" />
                </div>
                <h2 className="mt-5 text-lg font-medium tracking-tight text-foreground">
                  {t("emptyCart")}
                </h2>
                <p className="mt-2 max-w-xs text-sm text-muted-foreground">
                  {t("emptyCartDescription")}
                </p>
                <Button
                  className="mt-7 h-10 rounded-full px-7 text-sm font-medium"
                  asChild
                >
                  <IntentLink href={`${basePath}/products`} onClick={closeCart}>
                    {tc("continueShopping")}
                  </IntentLink>
                </Button>
              </div>
            ) : (
              <ul className="divide-y divide-border/70">
                {lineItems.map((item) => {
                  const productHref = `${basePath}/products/${item.slug}`;
                  return (
                    <li key={item.id} className="py-4 first:pt-1 last:pb-1">
                      <div className="flex items-start gap-3.5">
                        <IntentLink
                          href={productHref}
                          onClick={closeCart}
                          tabIndex={-1}
                          aria-hidden="true"
                          className="relative block size-16 shrink-0 overflow-hidden rounded-xl border border-border/60 bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 sm:size-18"
                        >
                          <ProductImage
                            src={item.thumbnail_url}
                            alt={item.name}
                            fill
                            className="h-full w-full object-contain object-center p-1.5"
                            sizes="72px"
                          />
                        </IntentLink>

                        <div className="flex min-w-0 flex-1 flex-col">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <IntentLink
                                href={productHref}
                                onClick={closeCart}
                                className="line-clamp-2 text-sm font-medium leading-snug text-foreground transition-colors hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                              >
                                {item.name}
                              </IntentLink>
                              {item.seller_name && (
                                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                                  {item.seller_name}
                                </p>
                              )}
                              <CartLineItemOptions
                                item={item}
                                className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground"
                                optionClassName="inline-flex items-center gap-x-2"
                              />
                              <LineItemGiftCardDetails item={item} />
                            </div>

                            <div className="shrink-0 text-right">
                              <CartPrice
                                amount={item.total}
                                compareAtAmount={item.compare_at_amount}
                                currency={item.currency}
                                variant="detail"
                                className="text-sm font-medium tabular-nums"
                              />
                            </div>
                          </div>

                          <div className="mt-2.5 flex items-center justify-end">
                            <button
                              type="button"
                              aria-label={t("removeItemLabel", {
                                name: item.name,
                              })}
                              className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
                              disabled={updating}
                              onClick={async () => {
                                await removeItem(item.id);
                                if (cart) {
                                  trackRemoveFromCart(item, cart.currency);
                                }
                              }}
                            >
                              <Trash2
                                aria-hidden="true"
                                className="size-3.5"
                              />
                              <span>{tc("remove")}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {!isEmpty && !loading && cart && (
            <div className="shrink-0 border-t border-border/80 bg-muted/25 px-5 py-4 sm:px-6 sm:py-5 max-lg:landscape:max-h-[50dvh] max-lg:landscape:overflow-y-auto">
              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between gap-4 text-muted-foreground">
                  <span>{tc("subtotal")}</span>
                  <span className="font-medium text-foreground tabular-nums">
                    {currencyTotals.length > 0
                      ? currencyTotals.map((ct) => ct.formatted).join(" + ")
                      : formatMoney(cart.item_total, cart.currency)}
                  </span>
                </div>

                {hasDiscount && (
                  <div className="flex items-center justify-between gap-4 text-muted-foreground">
                    <span>{tc("discount")}</span>
                    <span className="font-medium text-emerald-600 tabular-nums">
                      {formatMoney(cart.discount_total, cart.currency)}
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between gap-4 border-t border-border/70 pt-3">
                  <span className="text-base font-medium text-foreground">
                    {tc("total")}
                  </span>
                  <span className="text-base font-semibold text-foreground tabular-nums">
                    {hasMultipleCurrencies
                      ? estimatedCombined
                        ? `≈ ${estimatedCombined.formatted} ${estimatedCombined.targetCurrency}`
                        : currencyTotals.map((ct) => ct.formatted).join(" + ")
                      : currencyTotals[0]?.formatted ??
                        formatMoney(cart.total, cart.currency)}
                  </span>
                </div>

                {hasMultipleCurrencies && (
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Estimated using live FX rates. Each seller settles in their
                    own currency at checkout.
                  </p>
                )}
              </div>

              <Button
                className="mt-4 h-11 w-full rounded-full text-sm font-medium normal-case"
                asChild
              >
                <Link
                  href={`${basePath}/checkout/${cart.id}`}
                  onClick={closeCart}
                >
                  <span>{t("checkout")}</span>
                  <ArrowRight aria-hidden="true" className="size-4.5" />
                </Link>
              </Button>

              <div className="mt-3.5 flex items-center justify-between gap-3 text-xs text-muted-foreground">
                <Link
                  href={`${basePath}/cart`}
                  onClick={closeCart}
                  className="font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  {t("viewCart")}
                </Link>
                <span className="inline-flex items-center gap-1.5">
                  <LockKeyhole aria-hidden="true" className="size-3.5" />
                  {t("secureCheckout")}
                </span>
              </div>
            </div>
          )}
        </div>

        {updating && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/60 backdrop-blur-[1px]">
            <div className="size-6 animate-spin rounded-full border-2 border-foreground border-t-transparent motion-reduce:animate-none" />
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
