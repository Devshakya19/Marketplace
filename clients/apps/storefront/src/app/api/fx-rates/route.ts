import { NextResponse } from "next/server";
import { FALLBACK_USD_RATES } from "@/lib/utils/currency-fx";

const API_BASE =
  process.env.REPALIS_API_URL ||
  process.env.NEXT_PUBLIC_REPALIS_API_URL ||
  "http://127.0.0.1:8000";

export async function GET() {
  try {
    const res = await fetch(`${API_BASE}/v1/marketplace/fx-rates`, {
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.rates && typeof data.rates === "object") {
        return NextResponse.json(data);
      }
    }
  } catch {
    // Fall through to direct public feed / static fallback
  }

  try {
    const directRes = await fetch("https://open.er-api.com/v6/latest/USD", {
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(4000),
    });
    if (directRes.ok) {
      const directData = await directRes.json();
      if (directData?.rates && typeof directData.rates === "object") {
        return NextResponse.json({
          base: "USD",
          rates: { ...FALLBACK_USD_RATES, ...directData.rates, USD: 1 },
          source: "live",
          updated_at: new Date().toISOString(),
        });
      }
    }
  } catch {
    // Fall through to static fallback
  }

  return NextResponse.json({
    base: "USD",
    rates: FALLBACK_USD_RATES,
    source: "fallback",
    updated_at: new Date().toISOString(),
  });
}
