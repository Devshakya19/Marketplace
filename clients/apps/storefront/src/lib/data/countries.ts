"use server";

import type { CountryCode, LocaleCode } from "@/lib/repalis/sdk";
import { cacheLife, cacheTag } from "next/cache";
import { getClient, getLocaleOptions } from "@/lib/repalis";

export async function getCountries() {
  const options = await getLocaleOptions();
  return getClient().countries.list(options);
}

async function cachedGetCountry(
  iso: CountryCode,
  options: { locale?: LocaleCode; country?: CountryCode },
) {
  "use cache: remote";
  cacheLife("hours");
  cacheTag("country", `country-${iso}`);
  return getClient().countries.get(iso, { expand: ["states"] }, options);
}

export async function getCountry(iso: CountryCode) {
  const options = await getLocaleOptions();
  return cachedGetCountry(iso, options);
}
