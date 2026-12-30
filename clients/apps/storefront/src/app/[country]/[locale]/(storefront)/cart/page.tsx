"use client";

import type { LineItem } from "@/lib/repalis/sdk";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { CartOrderSummary } from "@/components/cart/CartOrderSummary";
import { CartPageLineItem } from "@/components/cart/CartPageLineItem";
import { IntentLink } from "@/components/navigation/IntentLink";
import { Button } from "@/components/ui/button";
import { ShoppingBag } from "@/components/ui/icons";
import { useCart } from "@/contexts/CartContext";
import { trackRemoveFromCart, trackViewCart } from "@/lib/analytics/gtm";
import { extractBasePath } from "@/lib/utils/path";

export default function CartPage() {
  const { cart, loading, updating, itemCount, removeItem } = useCart();
  const pathname = usePathname();
  const basePath = extractBasePath(pathname);
  const viewCartFiredRef = useRef(false);
  const t = useTranslations("cart");
  const tc = useTranslations("common");

  useEffect(() => {
    if (
      !loading &&
      cart &&
      cart.total_quantity > 0 &&
      !viewCartFiredRef.current
    ) {
      trackViewCart(cart);
      viewCartFiredRef.current = true;
    }
  }, [cart, loading]);

  const handleRemove = async (item: LineItem) => {
    await removeItem(item.id);
    if (cart) {
      trackRemoveFromCart(item, cart.currency);
    }
  };

  if (loading) {
    return (
      <section className="mx-auto w-full max-w-6xl px-5 py-10 md:px-8 lg:py-14">
        <div className="space-y-4">
          <div className="h-8 w-48 animate-pulse rounded-lg bg-muted" />
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="space-y-4">
              {[0, 1].map((idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-4 rounded-2xl border border-border/70 p-5"
                >
                  <div className="size-20 shrink-0 animate-pulse rounded-xl bg-muted" />
                  <div className="flex-1 space-y-2.5">
                    <div className="h-4 w-1/2 animate-pulse rounded bg-muted" />
                    <div className="h-3 w-1/4 animate-pulse rounded bg-muted" />
                  </div>
                </div>
              ))}
            </div>
            <div className="h-64 animate-pulse rounded-2xl border border-border/70 bg-muted/40" />
          </div>
        </div>
      </section>
    );
  }

  if (!cart?.items || cart.items.length === 0) {
    return (
      <section className="mx-auto w-full max-w-6xl px-5 py-12 md:px-8 lg:py-20">
        <div className="mx-auto flex max-w-lg flex-col items-center rounded-3xl border border-border/70 bg-muted/20 px-6 py-16 text-center sm:px-10">
          <div className="flex size-16 items-center justify-center rounded-2xl border border-border/70 bg-background text-muted-foreground shadow-xs">
            <ShoppingBag aria-hidden="true" className="size-7" />
          </div>
          <h1 className="mt-6 text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
            {t("emptyCart")}
          </h1>
          <p className="mt-2.5 max-w-sm text-sm leading-relaxed text-muted-foreground">
            {t("emptyCartDescription")}
          </p>
          <Button
            className="mt-8 h-11 rounded-full px-8 text-sm font-medium"
            asChild
          >
            <IntentLink href={`${basePath}/products`}>
              {tc("continueShopping")}
            </IntentLink>
          </Button>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto w-full max-w-6xl px-5 py-8 md:px-8 lg:py-12">
      <div className="space-y-7 lg:space-y-9">
        <header className="flex flex-wrap items-baseline justify-between gap-4 border-b border-border/70 pb-5">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
              {t("shoppingCart")}
            </h1>
            <span className="inline-flex items-center rounded-full bg-muted px-3 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
              {t("itemCount", { count: itemCount })}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            Instant digital access after payment
          </p>
        </header>

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_23rem] xl:grid-cols-[minmax(0,1fr)_25rem]">
          <section className="overflow-hidden rounded-2xl border border-border/80 bg-background">
            <ul className="divide-y divide-border/60">
              {cart.items.map((item) => (
                <CartPageLineItem
                  key={item.id}
                  item={item}
                  basePath={basePath}
                  disabled={updating}
                  onRemove={() => handleRemove(item)}
                />
              ))}
            </ul>
          </section>

          <CartOrderSummary cart={cart} basePath={basePath} />
        </div>
      </div>
    </section>
  );
}
