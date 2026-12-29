"use client";

import { useEffect, useState } from "react";
import { FALLBACK_USD_RATES } from "@/lib/utils/currency-fx";

let cachedRates: Record<string, number> | null = null;
let cachedAt = 0;
let inflightPromise: Promise<Record<string, number>> | null = null;

const CLIENT_CACHE_MS = 10 * 60 * 1000;

async function loadFxRates(): Promise<Record<string, number>> {
  const now = Date.now();
  if (cachedRates && now - cachedAt < CLIENT_CACHE_MS) {
    return cachedRates;
  }
  if (inflightPromise) {
    return inflightPromise;
  }

  inflightPromise = fetch("/api/fx-rates")
    .then(async (res) => {
      if (!res.ok) return FALLBACK_USD_RATES;
      const data = (await res.json()) as { rates?: Record<string, number> };
      if (data?.rates && typeof data.rates === "object") {
        cachedRates = { ...FALLBACK_USD_RATES, ...data.rates, USD: 1 };
        cachedAt = Date.now();
        return cachedRates;
      }
      return FALLBACK_USD_RATES;
    })
    .catch(() => FALLBACK_USD_RATES)
    .finally(() => {
      inflightPromise = null;
    });

  return inflightPromise;
}

export function useLiveFxRates(): Record<string, number> {
  const [rates, setRates] = useState<Record<string, number>>(
    () => cachedRates ?? FALLBACK_USD_RATES,
  );

  useEffect(() => {
    let active = true;
    loadFxRates().then((next) => {
      if (active) setRates(next);
    });
    return () => {
      active = false;
    };
  }, []);

  return rates;
}
