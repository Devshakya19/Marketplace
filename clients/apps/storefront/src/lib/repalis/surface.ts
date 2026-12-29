/**
 * A storefront surface is a distinct sales context backed by its own Repalis
 * sales channel.
 */
export type Surface = "dtc";

export const DEFAULT_SURFACE: Surface = "dtc";

/** All storefront surfaces. */
export const SURFACES: readonly Surface[] = ["dtc"];

/**
 * Cart cookie base name for a surface.
 */
export function cartCookieBaseName(_surface: Surface): string {
  return "_repalis_cart_token";
}

/**
 * Suffix appended to cache tags/keys.
 */
export function cacheTagSuffix(_surface: Surface): string {
  return "";
}
