import { formatMoney, type LineItem } from "@/lib/repalis/sdk";

/**
 * Emergency fallback rates relative to 1 USD for multi-currency cart previews
 * when live FX rates are unavailable. Live rates are fetched via /api/fx-rates.
 */
export const FALLBACK_USD_RATES: Record<string, number> = {
  USD: 1,
  INR: 86.5,
  EUR: 0.96,
  GBP: 0.79,
  CAD: 1.43,
  AUD: 1.6,
  SGD: 1.36,
  JPY: 157,
  AED: 3.67,
  PLN: 4.08,
  HUF: 395,
  CHF: 0.9,
  SEK: 11.0,
  NOK: 11.3,
  DKK: 7.15,
  BRL: 6.15,
  MXN: 20.5,
  NZD: 1.77,
  KRW: 1460,
  SAR: 3.75,
  ZAR: 18.7,
  TRY: 35.3,
  ILS: 3.65,
  CZK: 24.1,
  RON: 4.77,
  HKD: 7.78,
  THB: 34.2,
  IDR: 16200,
  MYR: 4.47,
  PHP: 58.0,
  TWD: 32.7,
  VND: 25400,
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
  primaryProductName: string;
}

export function convertApproxMoney(
  amount: number,
  fromCurrency: string,
  toCurrency: string,
  rates: Record<string, number> = FALLBACK_USD_RATES,
): number | null {
  const from = fromCurrency.toUpperCase();
  const to = toCurrency.toUpperCase();
  if (from === to) return amount;
  const fromRate = rates[from] ?? FALLBACK_USD_RATES[from];
  const toRate = rates[to] ?? FALLBACK_USD_RATES[to];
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
      primaryProductName: first?.name || first?.seller_name || "Item",
    };
  });
}

export function formatEstimatedCombinedTotal(
  items: CartLineWithSeller[],
  targetCurrency: string,
  rates: Record<string, number> = FALLBACK_USD_RATES,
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
    const converted = convertApproxMoney(lineAmount, cur, target, rates);
    if (converted === null) return null;
    sum += converted;
  }

  return {
    targetCurrency: target,
    formatted: formatMoney(sum, target),
    isConverted,
  };
}
