import type { CountryCode, CurrencyCode, LocaleCode } from "@/lib/repalis/sdk";
export interface RepalisNextConfig {
  /** Base URL of the Repalis API (e.g., 'https://api.repalis.com') */
  baseUrl: string;
  /** Publishable API key for Store API access */
  publishableKey: string;
  /** Cookie name for the cart order token (default: '_repalis_cart_token') */
  cartCookieName?: string;
  /** Cookie name for the JWT access token (default: '_repalis_jwt') */
  accessTokenCookieName?: string;
  /** Cookie name for country (default: 'repalis_country') */
  countryCookieName?: string;
  /** Cookie name for locale (default: 'repalis_locale') */
  localeCookieName?: string;
  /** Default locale for API requests */
  defaultLocale?: LocaleCode;
  /** Default currency for API requests */
  defaultCurrency?: CurrencyCode;
  /** Default country ISO code for market resolution */
  defaultCountry?: CountryCode;
}

export interface RepalisNextOptions {
  /** Locale for translated content (e.g., 'en', 'fr') */
  locale?: LocaleCode;
  /** Currency for prices (e.g., 'USD', 'EUR') */
  currency?: CurrencyCode;
  /** Country ISO code for market resolution (e.g., 'US', 'DE') */
  country?: CountryCode;
}
