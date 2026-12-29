import { formatMoney, type LineItem } from "@/lib/repalis/sdk";

/**
 * Approximate rates relative to 1 USD for multi-currency cart previews.
 * Final settlement uses the payment processor's live rate at checkout.
 */
const USD_RATES: Record<string, number> = {
  USD: 1,
  INR: 85,
  EUR: 0.92,
  GBP: 0.79,
  CAD: 1.38,
  AUD: 1.54,
  SGD: 1.34,
  JPY: 152,
  AED: 3.67,
};

export interface CartSellerMeta {
  seller_id?: string;
  seller_name?: string;
  seller_slug?: string;
  currency?: string;
}

export type CartLineWithSeller = LineItem & CartSellerMeta;

export interface SellerCartGroup {
  sellerKey: string;
  sellerName: string;
  sellerSlug: string | null;
  items: CartLineWithSeller[];
  currencyTotals: Array<{ currency: string; amount: number; formatted: string }>;
  primaryProductId: string;
}

export function convertApproxMoney(
  amount: number,
  fromCurrency: string,
  toCurrency: string,
): number | null {
  const from = fromCurrency.toUpperCase();
  const to = toCurrency.toUpperCase();
  if (from === to) return amount;
  const fromRate = USD_RATES[from];
  const toRate = USD_RATES[to];
  if (!fromRate || !toRate) return null;
  return (amount / fromRate) * toRate;
}

export function getCurrencyTotals(
  items: CartLineWithSeller[],
): Array<{ currency: string; amount: number; formatted: string }> {
  const map = new Map<string, number>();
  for (const item of items) {
    const cur = (item.currency || "USD").toUpperCase();
    const lineAmount = Number.parseFloat(item.total ?? item.price ?? "0") || 0;
    map.set(cur, (map.get(cur) ?? 0) + lineAmount);
  }
  return Array.from(map.entries()).map(([currency, amount]) => ({
    currency,
    amount,
    formatted: formatMoney(amount, currency),
  }));
}

export function groupCartItemsBySeller(
  items: CartLineWithSeller[],
): SellerCartGroup[] {
  const groups = new Map<string, CartLineWithSeller[]>();

  for (const item of items) {
    const key =
      item.seller_id || item.seller_slug || item.seller_name || "repalis";
    const list = groups.get(key) ?? [];
    list.push(item);
    groups.set(key, list);
  }

  return Array.from(groups.entries()).map(([sellerKey, groupItems]) => {
    const first = groupItems[0];
    return {
      sellerKey,
      sellerName: first?.seller_name || "Repalis Marketplace",
      sellerSlug: first?.seller_slug ?? null,
      items: groupItems,
      currencyTotals: getCurrencyTotals(groupItems),
      primaryProductId: first?.product_id || first?.variant_id || "",
    };
  });
}

export function formatEstimatedCombinedTotal(
  items: CartLineWithSeller[],
  targetCurrency: string,
): {
  targetCurrency: string;
  formatted: string;
  isConverted: boolean;
} | null {
  const target = targetCurrency.toUpperCase();
  let sum = 0;
  let isConverted = false;

  for (const item of items) {
    const cur = (item.currency || "USD").toUpperCase();
    const lineAmount = Number.parseFloat(item.total ?? item.price ?? "0") || 0;
    if (cur !== target) isConverted = true;
    const converted = convertApproxMoney(lineAmount, cur, target);
    if (converted === null) return null;
    sum += converted;
  }

  return {
    targetCurrency: target,
    formatted: formatMoney(sum, target),
    isConverted,
  };
}
