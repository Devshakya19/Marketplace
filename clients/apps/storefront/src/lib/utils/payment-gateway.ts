import type { CurrencyCode } from "@/lib/repalis/sdk";
/**
 * Gateway type registry for conditional SDK loading.
 *
 * Maps Repalis PaymentMethod.type (API shorthand) to a frontend gateway
 * identifier so the checkout can dynamically import the right SDK component.
 *
 * Only session-based gateways need this mapping. Non-session methods
 * (session_required === false) use the direct payment flow with no SDK.
 */

/** Known gateway identifiers for conditional SDK loading */
export type GatewayId = "stripe" | "adyen" | "paypal" | "razorpay" | "unknown";

/**
 * Map Repalis PaymentMethod.type (API shorthand) → frontend gateway ID.
 *
 * The Store API returns `Repalis::Gateway.api_type` — for provider gems
 * that ship a top-level `Gateway` class, that's the outer module name
 * stripped of its `Repalis` prefix and underscored:
 *
 *   RepalisStripe::Gateway          → "stripe"
 *   RepalisAdyen::Gateway           → "adyen"
 *   RepalisPaypalCheckout::Gateway  → "paypal_checkout"
 *   RepalisRazorpayCheckout::Gateway → "razorpay_checkout"
 *
 * For gems whose shorthand already matches the frontend ID (`stripe`,
 * `adyen`), the map mostly normalises the suffixed forms. Legacy Rails
 * STI class names are kept for backwards compatibility with older Repalis
 * backends that haven't been upgraded yet.
 *
 * Adding a new gateway integration is a single line here.
 */
const GATEWAY_TYPE_MAP: Record<string, GatewayId> = {
  // Stripe (repalis_stripe gem)
  stripe: "stripe",
  "RepalisStripe::Gateway": "stripe",
  "Repalis::Gateway::StripeGateway": "stripe",
  // Adyen (repalis_adyen gem)
  adyen: "adyen",
  "RepalisAdyen::Gateway": "adyen",
  "Repalis::Gateway::AdyenGateway": "adyen",
  // PayPal (repalis_paypal_checkout gem)
  paypal_checkout: "paypal",
  paypal: "paypal",
  "RepalisPaypalCheckout::Gateway": "paypal",
  "Repalis::Gateway::PayPalExpress": "paypal",
  // Razorpay (repalis_razorpay_checkout gem)
  razorpay_checkout: "razorpay",
  razorpay: "razorpay",
  "RepalisRazorpayCheckout::Gateway": "razorpay",
  "Repalis::Gateway::RazorpayGateway": "razorpay",
};

/**
 * Resolve a Repalis PaymentMethod.type to a frontend gateway identifier.
 * Returns "unknown" for unrecognised session-based gateways.
 */
export function resolveGatewayId(paymentMethodType: string): GatewayId {
  return GATEWAY_TYPE_MAP[paymentMethodType] ?? "unknown";
}

function sessionString(
  data: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = data[key];
  return typeof value === "string" && value !== "" ? value : undefined;
}

/** What PayPal's JS SDK loads with, from a PayPal payment session. */
export interface PayPalSessionOptions {
  orderId: string;
  /** The client id that created the order; the SDK must load with it. */
  clientId: string;
  /** The order's own intent; the SDK refuses an order of another one. */
  intent: "CAPTURE" | "AUTHORIZE";
}

/**
 * A PayPal session's SDK options. Repalis writes the client id and intent on
 * every session, so one without them is a misconfigured backend: the method
 * shows as unavailable rather than loading PayPal with guessed values.
 *
 * @param data the session's external data, with `_external_id` added
 */
export function paypalSessionOptions(
  data: Record<string, unknown>,
): PayPalSessionOptions | undefined {
  const orderId = sessionString(data, "_external_id");
  const clientId = sessionString(data, "client_id");
  const intent = data.intent;
  if (!orderId || !clientId) return undefined;
  if (intent !== "CAPTURE" && intent !== "AUTHORIZE") return undefined;
  return { orderId, clientId, intent };
}

/** What Adyen Drop-in loads with, from an Adyen payment session. */
export interface AdyenSessionOptions {
  sessionId: string;
  sessionData: string;
  /** The client key of the credential that created the session. */
  clientKey: string;
  environment: "test" | "live";
}

/**
 * An Adyen session's Drop-in options. Repalis writes the client key and
 * environment on every session, so one without them is a misconfigured
 * backend (a client key is blank until the gateway's setup has run): the
 * method shows as unavailable rather than loading Drop-in in a guessed
 * environment.
 *
 * @param data the session's external data, with `_external_id` added
 */
export function adyenSessionOptions(
  data: Record<string, unknown>,
): AdyenSessionOptions | undefined {
  const sessionId = sessionString(data, "_external_id");
  const sessionData = sessionString(data, "session_data");
  const clientKey = sessionString(data, "client_key");
  const environment = data.environment;
  if (!sessionId || !sessionData || !clientKey) return undefined;
  if (environment !== "test" && environment !== "live") return undefined;
  return { sessionId, sessionData, clientKey, environment };
}

// Adyen's currency table is leading over ISO 4217 for these
// (docs.adyen.com/development-resources/currency-codes).
const ADYEN_DECIMALS: Record<string, number> = {
  CLP: 2,
  ISK: 2,
  CVE: 0,
  IDR: 0,
};

/**
 * An amount in the minor units Adyen counts for the currency, for Drop-in's
 * displayed total.
 */
export function adyenMinorUnits(
  amount: string,
  currency: CurrencyCode,
): number {
  const code = currency.toUpperCase();
  const decimals =
    ADYEN_DECIMALS[code] ??
    new Intl.NumberFormat("en", {
      style: "currency",
      currency: code,
    }).resolvedOptions().maximumFractionDigits ??
    2;
  return Math.round(Number(amount) * 10 ** decimals);
}
