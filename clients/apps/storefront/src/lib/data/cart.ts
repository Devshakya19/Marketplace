"use server";

import type {
  Cart,
  CreateCartParams,
  GiftCardRecipientParams,
  LineItem,
} from "@/lib/repalis/sdk";
import { formatMoney } from "@/lib/repalis/sdk";
import { updateTag } from "next/cache";
import { cookies } from "next/headers";
import {
  cacheTagSuffix,
  clearCartCookies,
  DEFAULT_SURFACE,
  type Surface,
} from "@/lib/repalis";
import { actionResult } from "./utils";

const LOCAL_CART_COOKIE = "repalis_local_cart";
const CART_MAX_AGE = 60 * 60 * 24 * 30;

interface StoredCartItem {
  id: string;
  variant_id: string;
  product_id: string;
  slug: string;
  name: string;
  thumbnail: string | null;
  quantity: number;
  price_cents: number;
  currency: string;
  seller_id?: string;
  seller_name?: string;
  seller_slug?: string;
}

interface StoredCart {
  id: string;
  items: StoredCartItem[];
}

function cartTag(surface: Surface): string {
  return `cart${cacheTagSuffix(surface)}`;
}

function getApiBaseUrl(): string {
  return (
    process.env.REPALIS_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://localhost:8000"
  );
}

async function readStoredCart(): Promise<StoredCart | null> {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(LOCAL_CART_COOKIE)?.value;
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredCart;
    if (!parsed || !Array.isArray(parsed.items)) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function writeStoredCart(stored: StoredCart | null): Promise<void> {
  const cookieStore = await cookies();
  if (!stored || stored.items.length === 0) {
    cookieStore.delete(LOCAL_CART_COOKIE);
    return;
  }
  cookieStore.set(LOCAL_CART_COOKIE, JSON.stringify(stored), {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    maxAge: CART_MAX_AGE,
  });
}

function toCartObject(stored: StoredCart | null): Cart | null {
  if (!stored || stored.items.length === 0) return null;

  const currency = (stored.items[0]?.currency || "USD").toUpperCase();
  let totalCents = 0;
  let itemCount = 0;

  const lineItems: LineItem[] = stored.items.map((item) => {
    const lineCents = item.price_cents * item.quantity;
    totalCents += lineCents;
    itemCount += item.quantity;
    const unitAmount = (item.price_cents / 100).toFixed(2);
    const lineAmount = (lineCents / 100).toFixed(2);

    return {
      id: item.id,
      variant_id: item.variant_id,
      product_id: item.product_id,
      slug: item.slug,
      name: item.name,
      thumbnail: item.thumbnail,
      thumbnail_url: item.thumbnail,
      quantity: item.quantity,
      price: unitAmount,
      total: lineAmount,
      display_price: formatMoney(item.price_cents / 100, item.currency),
      display_total: formatMoney(lineCents / 100, item.currency),
      currency: item.currency,
      seller_id: item.seller_id,
      seller_name: item.seller_name,
      seller_slug: item.seller_slug,
      options_text: "",
      purchasable: true,
      in_stock: true,
    } as unknown as LineItem;
  });

  const totalAmount = (totalCents / 100).toFixed(2);
  const displayTotal = formatMoney(totalCents / 100, currency);

  return {
    id: stored.id,
    token: stored.id,
    number: stored.id,
    currency,
    item_count: itemCount,
    total_quantity: itemCount,
    items: lineItems,
    amount: totalAmount,
    total: totalAmount,
    item_total: totalAmount,
    display_total: displayTotal,
    display_item_total: displayTotal,
    display_amount: displayTotal,
    discount_total: "0.00",
    display_discount_total: formatMoney(0, currency),
    tax_total: "0.00",
    display_tax_total: formatMoney(0, currency),
    ship_total: "0.00",
    display_ship_total: formatMoney(0, currency),
    included_tax_total: "0.00",
    additional_tax_total: "0.00",
    adjustment_total: "0.00",
    completed_at: null,
    requirements: [],
  } as unknown as Cart;
}

export async function getCart(
  _explicitCartId?: string,
  _surface: Surface = DEFAULT_SURFACE,
): Promise<Cart | null> {
  return toCartObject(await readStoredCart());
}

export async function lookUpCart(_surface: Surface = DEFAULT_SURFACE) {
  return actionResult(
    async () => ({ cart: toCartObject(await readStoredCart()) }),
    "Failed to load cart",
  );
}

export async function getOrCreateCart(
  _params?: CreateCartParams,
  _surface: Surface = DEFAULT_SURFACE,
): Promise<Cart> {
  const existing = await readStoredCart();
  if (existing) {
    return (
      toCartObject(existing) ??
      ({
        id: existing.id,
        token: existing.id,
        currency: "USD",
        item_count: 0,
        items: [],
      } as unknown as Cart)
    );
  }
  const fresh: StoredCart = { id: `cart_${crypto.randomUUID()}`, items: [] };
  await writeStoredCart(fresh);
  return {
    id: fresh.id,
    token: fresh.id,
    currency: "USD",
    item_count: 0,
    items: [],
  } as unknown as Cart;
}

export async function clearCart(surface: Surface = DEFAULT_SURFACE) {
  return actionResult(async () => {
    await writeStoredCart(null);
    await clearCartCookies(surface).catch(() => {});
    updateTag(cartTag(surface));
    return {};
  }, "Failed to clear cart");
}

export async function addToCart(
  variantId: string,
  quantity: number,
  surface: Surface = DEFAULT_SURFACE,
  _recipient?: GiftCardRecipientParams,
) {
  return actionResult(async () => {
    const res = await fetch(
      `${getApiBaseUrl()}/v1/marketplace/products/${encodeURIComponent(variantId)}`,
      { cache: "no-store" },
    );
    if (!res.ok) {
      throw new Error("Product not found");
    }
    const product = (await res.json()) as {
      id: string;
      name: string;
      organization_id?: string;
      organization?: { id?: string; name?: string; slug?: string } | null;
      seller?: { id?: string; name?: string; slug?: string } | null;
      prices?: Array<{
        price_amount?: number | null;
        price_per_seat?: number | null;
        price_currency?: string;
        is_archived?: boolean;
      }>;
      medias?: Array<{ public_url?: string | null }>;
    };

    const activePrice =
      product.prices?.find((p) => !p.is_archived) ?? product.prices?.[0];
    const priceCents =
      typeof activePrice?.price_amount === "number"
        ? activePrice.price_amount
        : typeof activePrice?.price_per_seat === "number"
          ? activePrice.price_per_seat
          : 0;
    const currency = (activePrice?.price_currency || "USD").toUpperCase();
    const thumbnail = product.medias?.[0]?.public_url ?? null;
    const sellerId =
      product.seller?.id || product.organization?.id || product.organization_id;
    const sellerName =
      product.seller?.name || product.organization?.name || "Repalis Marketplace";
    const sellerSlug = product.seller?.slug || product.organization?.slug;

    const stored = (await readStoredCart()) ?? {
      id: `cart_${crypto.randomUUID()}`,
      items: [],
    };
    const existing = stored.items.find((i) => i.variant_id === variantId);
    if (existing) {
      existing.quantity = 1;
      if (sellerId) existing.seller_id = sellerId;
      if (sellerName) existing.seller_name = sellerName;
      if (sellerSlug) existing.seller_slug = sellerSlug;
    } else {
      stored.items.push({
        id: `li_${product.id}`,
        variant_id: product.id,
        product_id: product.id,
        slug: product.id,
        name: product.name,
        thumbnail,
        quantity: 1,
        price_cents: priceCents,
        currency,
        seller_id: sellerId,
        seller_name: sellerName,
        seller_slug: sellerSlug,
      });
    }

    await writeStoredCart(stored);
    updateTag(cartTag(surface));
    return { cart: toCartObject(stored)! };
  }, "Failed to add item to cart");
}

export async function updateCartItem(
  lineItemId: string,
  quantity: number,
  surface: Surface = DEFAULT_SURFACE,
) {
  return actionResult(async () => {
    const stored = await readStoredCart();
    if (!stored) throw new Error("Cart not found");

    if (quantity <= 0) {
      stored.items = stored.items.filter((i) => i.id !== lineItemId);
    } else {
      const target = stored.items.find((i) => i.id === lineItemId);
      if (target) target.quantity = quantity;
    }

    await writeStoredCart(stored);
    updateTag(cartTag(surface));
    return { cart: toCartObject(stored)! };
  }, "Failed to update cart item");
}

export async function removeCartItem(
  lineItemId: string,
  surface: Surface = DEFAULT_SURFACE,
) {
  return actionResult(async () => {
    const stored = await readStoredCart();
    if (!stored) throw new Error("Cart not found");

    stored.items = stored.items.filter((i) => i.id !== lineItemId);
    await writeStoredCart(stored);
    updateTag(cartTag(surface));
    return { cart: toCartObject(stored)! };
  }, "Failed to remove cart item");
}

export async function removeCartProduct(
  productId: string,
  surface: Surface = DEFAULT_SURFACE,
) {
  return actionResult(async () => {
    const stored = await readStoredCart();
    if (!stored) return { cart: null };
    stored.items = stored.items.filter((i) => i.product_id !== productId);
    await writeStoredCart(stored);
    updateTag(cartTag(surface));
    return { cart: toCartObject(stored) };
  }, "Failed to remove purchased item");
}

export async function associateCartWithUser(
  _surface: Surface = DEFAULT_SURFACE,
) {
  return actionResult(async () => ({}), "Failed to associate cart");
}

export interface StorefrontCheckoutBenefit {
  id?: string;
  description?: string | null;
}

export interface StorefrontCheckoutProduct {
  id: string;
  name: string;
  description?: string | null;
  is_recurring?: boolean;
  recurring_interval?: string | null;
  benefits?: StorefrontCheckoutBenefit[] | null;
  medias?: Array<{ public_url?: string | null }>;
}

export interface StorefrontCheckoutDiscount {
  id?: string;
  code?: string | null;
  name?: string | null;
  type?: string | null;
  basis_points?: number | null;
  amount?: number | null;
}

export interface StorefrontBillingAddress {
  country: string;
  state?: string | null;
  city?: string | null;
  postal_code?: string | null;
  line1?: string | null;
  line2?: string | null;
}

export interface StorefrontBillingAddressFields {
  country?: boolean;
  state?: boolean;
  city?: boolean;
  postal_code?: boolean;
  line1?: boolean;
  line2?: boolean;
}

export interface StorefrontCheckoutSession {
  id: string;
  client_secret: string;
  status: string;
  amount: number;
  net_amount?: number;
  tax_amount: number;
  tax_behavior?: string | null;
  discount_amount?: number;
  total_amount: number;
  currency: string;
  allow_discount_codes?: boolean;
  is_discount_applicable?: boolean;
  is_payment_required: boolean;
  is_payment_form_required?: boolean;
  payment_processor?: string | null;
  payment_processor_metadata?: Record<string, string> | null;
  customer_email?: string | null;
  customer_name?: string | null;
  customer_billing_address?: StorefrontBillingAddress | null;
  customer_billing_address_fields?: StorefrontBillingAddressFields | null;
  discount?: StorefrontCheckoutDiscount | null;
  product?: StorefrontCheckoutProduct | null;
  organization?: { id: string; name: string; slug: string } | null;
  url?: string | null;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CLIENT_SECRET_PREFIX = "repalis_c_";

function parseCheckoutError(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== "object") return fallback;
  const detail = (payload as { detail?: unknown }).detail;
  if (typeof detail === "string" && detail.trim()) {
    return detail.trim();
  }
  if (Array.isArray(detail) && detail.length > 0) {
    const first = detail[0] as { msg?: string; loc?: unknown[] };
    if (typeof first?.msg === "string" && first.msg.trim()) {
      const field = Array.isArray(first.loc)
        ? String(first.loc[first.loc.length - 1] ?? "")
        : "";
      if (field === "discount_code") return "That discount code is not valid for this order.";
      if (field === "customer_email") return "Enter a valid email address.";
      if (field === "customer_name") return "Enter a valid full name.";
      if (field === "state") return "Select your billing state.";
      if (field === "country") return "Select your billing country.";
      return first.msg.trim();
    }
  }
  const message = (payload as { error?: unknown; message?: unknown }).error ??
    (payload as { message?: unknown }).message;
  if (typeof message === "string" && message.trim()) return message.trim();
  return fallback;
}

async function getAuthenticatedBuyerIdentity(sessionCookie?: string): Promise<{
  email: string;
  name: string | null;
} | null> {
  if (!sessionCookie) return null;
  try {
    const res = await fetch(`${getApiBaseUrl()}/v1/users/me`, {
      headers: { cookie: `repalis_session=${sessionCookie}` },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      email?: string;
      first_name?: string | null;
      last_name?: string | null;
    };
    if (!data?.email) return null;
    const parts = [data.first_name, data.last_name]
      .map((part) => (typeof part === "string" ? part.trim() : ""))
      .filter(Boolean);
    return {
      email: data.email,
      name: parts.length > 0 ? parts.join(" ") : null,
    };
  } catch {
    return null;
  }
}

function sanitizeCheckoutUpdateBody(
  body: Record<string, unknown>,
  identity: { email: string; name: string | null } | null,
): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};

  if ("discount_code" in body) {
    if (body.discount_code === null) {
      sanitized.discount_code = null;
    } else if (typeof body.discount_code === "string") {
      sanitized.discount_code = body.discount_code.trim() || null;
    }
  }

  if (identity) {
    sanitized.customer_email = identity.email;
    if (identity.name) {
      sanitized.customer_name = identity.name;
    } else if (typeof body.customer_name === "string" && body.customer_name.trim()) {
      sanitized.customer_name = body.customer_name.trim();
    }
  } else {
    if (typeof body.customer_email === "string" && body.customer_email.trim()) {
      sanitized.customer_email = body.customer_email.trim();
    }
    if (typeof body.customer_name === "string" && body.customer_name.trim()) {
      sanitized.customer_name = body.customer_name.trim();
    }
  }

  const rawAddress = body.customer_billing_address;
  if (rawAddress && typeof rawAddress === "object" && !Array.isArray(rawAddress)) {
    const addr = rawAddress as Record<string, unknown>;
    if (typeof addr.country === "string" && addr.country.trim().length === 2) {
      const cleanAddr: Record<string, string> = {
        country: addr.country.trim().toUpperCase(),
      };
      for (const key of ["state", "city", "postal_code", "line1", "line2"]) {
        if (typeof addr[key] === "string" && addr[key].trim()) {
          cleanAddr[key] = addr[key].trim();
        }
      }
      sanitized.customer_billing_address = cleanAddr;
    }
  }

  return sanitized;
}

export async function createStorefrontCheckoutSession(params: {
  productId: string;
  returnUrl?: string;
  successUrl?: string;
}): Promise<
  | { success: true; checkout: StorefrontCheckoutSession }
  | { success: false; error: string }
> {
  if (!UUID_REGEX.test(params.productId)) {
    return { success: false, error: "Invalid product identifier." };
  }
  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get("repalis_session")?.value;
    const res = await fetch(`${getApiBaseUrl()}/v1/marketplace/checkouts`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(sessionCookie
          ? { cookie: `repalis_session=${sessionCookie}` }
          : undefined),
      },
      body: JSON.stringify({
        product_id: params.productId,
        return_url: params.returnUrl,
        success_url: params.successUrl,
      }),
      cache: "no-store",
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      return {
        success: false,
        error: parseCheckoutError(err, "Could not start checkout."),
      };
    }
    const checkout = (await res.json()) as StorefrontCheckoutSession;
    return { success: true, checkout };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Could not start checkout.",
    };
  }
}

export async function updateStorefrontCheckout(
  clientSecret: string,
  body: Record<string, unknown>,
): Promise<
  | { success: true; checkout: StorefrontCheckoutSession }
  | { success: false; error: string }
> {
  if (!clientSecret.startsWith(CLIENT_SECRET_PREFIX)) {
    return { success: false, error: "Invalid checkout session." };
  }
  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get("repalis_session")?.value;
    const identity = await getAuthenticatedBuyerIdentity(sessionCookie);
    const payload = sanitizeCheckoutUpdateBody(body, identity);

    const res = await fetch(
      `${getApiBaseUrl()}/v1/checkouts/client/${encodeURIComponent(clientSecret)}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(sessionCookie
            ? { cookie: `repalis_session=${sessionCookie}` }
            : undefined),
        },
        body: JSON.stringify(payload),
        cache: "no-store",
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      return {
        success: false,
        error: parseCheckoutError(err, "Could not update checkout."),
      };
    }
    const checkout = (await res.json()) as StorefrontCheckoutSession;
    return { success: true, checkout };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Could not update checkout.",
    };
  }
}

export async function prepareStorefrontRazorpayOrder(
  clientSecret: string,
  body: Record<string, unknown> = {},
): Promise<
  | { success: true; checkout: StorefrontCheckoutSession }
  | { success: false; error: string }
> {
  if (!clientSecret.startsWith(CLIENT_SECRET_PREFIX)) {
    return { success: false, error: "Invalid checkout session." };
  }
  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get("repalis_session")?.value;
    const identity = await getAuthenticatedBuyerIdentity(sessionCookie);
    const payload = sanitizeCheckoutUpdateBody(body, identity);

    const res = await fetch(
      `${getApiBaseUrl()}/v1/checkouts/client/${encodeURIComponent(clientSecret)}/razorpay-order`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(sessionCookie
            ? { cookie: `repalis_session=${sessionCookie}` }
            : undefined),
        },
        body: JSON.stringify(Object.keys(payload).length > 0 ? payload : null),
        cache: "no-store",
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      return {
        success: false,
        error: parseCheckoutError(err, "Could not prepare payment order."),
      };
    }
    const checkout = (await res.json()) as StorefrontCheckoutSession;
    return { success: true, checkout };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Could not prepare payment order.",
    };
  }
}

export async function confirmStorefrontCheckout(
  clientSecret: string,
  body: Record<string, unknown>,
): Promise<
  | { success: true; checkout: StorefrontCheckoutSession }
  | { success: false; error: string }
> {
  if (!clientSecret.startsWith(CLIENT_SECRET_PREFIX)) {
    return { success: false, error: "Invalid checkout session." };
  }
  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get("repalis_session")?.value;
    const identity = await getAuthenticatedBuyerIdentity(sessionCookie);
    const payload = sanitizeCheckoutUpdateBody(body, identity);

    if (
      typeof body.razorpay_order_id === "string" &&
      typeof body.razorpay_payment_id === "string" &&
      typeof body.razorpay_signature === "string"
    ) {
      payload.razorpay_order_id = body.razorpay_order_id;
      payload.razorpay_payment_id = body.razorpay_payment_id;
      payload.razorpay_signature = body.razorpay_signature;
    }

    if (typeof body.confirmation_token_id === "string") {
      payload.confirmation_token_id = body.confirmation_token_id;
    }

    const res = await fetch(
      `${getApiBaseUrl()}/v1/checkouts/client/${encodeURIComponent(clientSecret)}/confirm`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(sessionCookie
            ? { cookie: `repalis_session=${sessionCookie}` }
            : undefined),
        },
        body: JSON.stringify(payload),
        cache: "no-store",
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      return {
        success: false,
        error: parseCheckoutError(err, "Payment confirmation failed."),
      };
    }
    const checkout = (await res.json()) as StorefrontCheckoutSession;
    return { success: true, checkout };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Payment confirmation failed.",
    };
  }
}

export interface StorefrontCartBundleItem {
  checkout_id: string;
  client_secret: string;
  product_id: string;
  product_name: string;
  seller_name: string;
  native_currency: string;
  native_amount: number;
  converted_amount: number;
  fx_rate: number;
}

export interface StorefrontCartBundleSession {
  bundle_id: string;
  presentment_currency: string;
  total_amount: number;
  fx_source: "live" | "cache" | "fallback";
  fx_updated_at: string;
  razorpay_order_id: string;
  razorpay_key_id: string;
  items: StorefrontCartBundleItem[];
}

export async function createStorefrontCartBundleSession(params: {
  productIds: string[];
  presentmentCurrency: string;
  customerEmail?: string | null;
  customerName?: string | null;
}): Promise<
  | { success: true; bundle: StorefrontCartBundleSession }
  | { success: false; error: string }
> {
  const validIds = params.productIds.filter((id) => UUID_REGEX.test(id));
  if (validIds.length === 0) {
    return { success: false, error: "No valid products in cart." };
  }
  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get("repalis_session")?.value;
    const res = await fetch(`${getApiBaseUrl()}/v1/marketplace/cart-checkouts`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(sessionCookie
          ? { cookie: `repalis_session=${sessionCookie}` }
          : undefined),
      },
      body: JSON.stringify({
        product_ids: validIds,
        presentment_currency: params.presentmentCurrency.toUpperCase(),
        customer_email: params.customerEmail ?? undefined,
        customer_name: params.customerName ?? undefined,
      }),
      cache: "no-store",
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      return {
        success: false,
        error: parseCheckoutError(err, "Could not start unified cart checkout."),
      };
    }
    const bundle = (await res.json()) as StorefrontCartBundleSession;
    return { success: true, bundle };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Could not start unified cart checkout.",
    };
  }
}

export async function confirmStorefrontCartBundle(
  bundleId: string,
  body: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
    customer_name?: string;
    customer_email?: string;
  },
): Promise<{ success: true; order_count: number } | { success: false; error: string }> {
  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get("repalis_session")?.value;
    const res = await fetch(
      `${getApiBaseUrl()}/v1/marketplace/cart-checkouts/${encodeURIComponent(bundleId)}/confirm`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(sessionCookie
            ? { cookie: `repalis_session=${sessionCookie}` }
            : undefined),
        },
        body: JSON.stringify(body),
        cache: "no-store",
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      return {
        success: false,
        error: parseCheckoutError(err, "Payment confirmation failed."),
      };
    }
    const data = (await res.json()) as { order_count?: number };
    return { success: true, order_count: data.order_count ?? 1 };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Payment confirmation failed.",
    };
  }
}
