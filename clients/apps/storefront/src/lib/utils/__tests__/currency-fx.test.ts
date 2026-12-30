import { describe, expect, it } from "vitest";
import {
  convertApproxMoney,
  formatEstimatedCombinedTotal,
  getCurrencyTotals,
  groupCartItemsBySeller,
  type CartLineWithSeller,
} from "../currency-fx";

describe("currency-fx", () => {
  it("converts amounts using provided live rates", () => {
    const liveRates = { USD: 1, INR: 90, EUR: 0.9 };
    expect(convertApproxMoney(100, "USD", "INR", liveRates)).toBe(9000);
    expect(convertApproxMoney(9000, "INR", "USD", liveRates)).toBe(100);
    expect(convertApproxMoney(50, "EUR", "EUR", liveRates)).toBe(50);
  });

  it("groups items by seller and summarizes currency totals", () => {
    const items = [
      {
        id: "li_1",
        product_id: "prod_1",
        variant_id: "prod_1",
        name: "draark",
        price: "2000.00",
        total: "2000.00",
        currency: "INR",
        seller_id: "org_1",
        seller_name: "Repalis",
        seller_slug: "repalis",
      },
      {
        id: "li_2",
        product_id: "prod_2",
        variant_id: "prod_2",
        name: "MeltedSQL Pro",
        price: "199.00",
        total: "199.00",
        currency: "USD",
        seller_id: "org_2",
        seller_name: "MeltedSQL",
        seller_slug: "melted-sql",
      },
    ] as unknown as CartLineWithSeller[];

    const totals = getCurrencyTotals(items);
    expect(totals).toHaveLength(2);
    expect(totals[0]?.currency).toBe("INR");
    expect(totals[1]?.currency).toBe("USD");

    const groups = groupCartItemsBySeller(items);
    expect(groups).toHaveLength(2);
    expect(groups[0]?.primaryProductName).toBe("draark");
    expect(groups[1]?.primaryProductName).toBe("MeltedSQL Pro");

    const combined = formatEstimatedCombinedTotal(items, "INR", {
      USD: 1,
      INR: 90,
    });
    expect(combined?.targetCurrency).toBe("INR");
    expect(combined?.isConverted).toBe(true);
    expect(combined?.formatted).toContain("19,910");
  });
});
