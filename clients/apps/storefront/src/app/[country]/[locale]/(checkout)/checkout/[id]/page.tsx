import type { Address, Cart, Country } from "@/lib/repalis/sdk";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { routeParams } from "@/i18n/route-params";
import {
  createStorefrontCheckoutSession,
  getCart,
} from "@/lib/data/cart";
import { getCustomer } from "@/lib/data/customer";
import type { CheckoutOrderFields } from "@/types/custom-fields";
import { StorefrontCheckoutView } from "./StorefrontCheckoutView";

export interface CheckoutInitialData {
  cart: Cart;
  countries: Country[];
  isAuthenticated: boolean;
  selectableAddresses: Address[];
  orderFields: CheckoutOrderFields;
}

interface CheckoutPageProps {
  params: Promise<{
    id: string;
    country: string;
    locale: string;
  }>;
  searchParams?: Promise<{
    product?: string;
    from_cart?: string;
  }>;
}

async function CheckoutDataLoader({ params, searchParams }: CheckoutPageProps) {
  const [{ id, country: urlCountry, locale }, query] = await Promise.all([
    params.then(routeParams),
    searchParams ?? Promise.resolve({} as { product?: string; from_cart?: string }),
  ]);
  const basePath = `/${urlCountry}/${locale}`;

  const [cart, customer] = await Promise.all([getCart(), getCustomer()]);
  const directProductId =
    id === "direct" && typeof query.product === "string"
      ? query.product
      : undefined;
  const fromCart = query.from_cart === "1";
  const targetProductId = directProductId ?? cart?.items[0]?.product_id;
  const backHref =
    directProductId && !fromCart
      ? `${basePath}/products/${encodeURIComponent(directProductId)}`
      : `${basePath}/cart`;
  const backLabel =
    directProductId && !fromCart ? "Back to product" : "Back to cart";

  if (!targetProductId) {
    return (
      <div className="mx-auto max-w-md px-6 py-24 text-center">
        <h1 className="text-3xl font-light tracking-tight text-foreground">
          Your cart is empty
        </h1>
        <p className="mt-3 text-body font-light text-muted-foreground">
          Add a product before continuing to checkout.
        </p>
        <Button asChild size="lg" className="mt-8">
          <Link href={`${basePath}/products`}>Browse products</Link>
        </Button>
      </div>
    );
  }

  const sessionRes = await createStorefrontCheckoutSession({
    productId: targetProductId,
  });

  if (!sessionRes.success) {
    return (
      <div className="mx-auto max-w-md px-6 py-24 text-center">
        <h1 className="text-3xl font-light tracking-tight text-foreground">
          Unable to start checkout
        </h1>
        <p className="mt-3 text-body font-light text-muted-foreground">
          {sessionRes.error}
        </p>
        <Button asChild size="lg" className="mt-8">
          <Link href={backHref}>{backLabel}</Link>
        </Button>
      </div>
    );
  }

  const fullNameParts = [customer?.first_name, customer?.last_name]
    .map((part) => (typeof part === "string" ? part.trim() : ""))
    .filter(Boolean);
  const authenticatedUser = customer?.email
    ? {
        email: customer.email,
        name: fullNameParts.length > 0 ? fullNameParts.join(" ") : null,
      }
    : null;

  return (
    <StorefrontCheckoutView
      initialCheckout={sessionRes.checkout}
      cart={directProductId ? null : cart}
      basePath={basePath}
      backHref={backHref}
      backLabel={backLabel}
      isDirect={Boolean(directProductId) && !fromCart}
      purchasedProductId={fromCart ? targetProductId : undefined}
      defaultCountry={urlCountry.toUpperCase()}
      authenticatedUser={authenticatedUser}
    />
  );
}

export default function CheckoutPage({
  params,
  searchParams,
}: CheckoutPageProps) {
  return (
    <Suspense>
      <CheckoutDataLoader params={params} searchParams={searchParams} />
    </Suspense>
  );
}
