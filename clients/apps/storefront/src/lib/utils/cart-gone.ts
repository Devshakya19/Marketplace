import { RepalisError } from "@/lib/repalis/sdk";

/**
 * Whether Repalis's answer says the token opens no cart: the cart was deleted,
 * its token replaced, or it became an order. Any other failure, such as an
 * outage, says nothing about the cart.
 */
export function isCartGone(error: unknown): boolean {
  return (
    error instanceof RepalisError &&
    (error.status === 404 ||
      error.status === 403 ||
      error.code === "cart_invalid_state")
  );
}
