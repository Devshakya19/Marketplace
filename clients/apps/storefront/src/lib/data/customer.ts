"use server";

import type { Customer } from "@/lib/repalis/sdk";
import { updateTag } from "next/cache";
import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import {
  cacheTagSuffix,
  clearAccessToken,
  clearAllCartCookies,
  clearAuthCookies,
  clearCartCookies,
  clearRefreshToken,
  ensureFreshSession,
  getAccessToken,
  getBuyerIpOptions,
  getCartId,
  getCartToken,
  getClient,
  getRefreshToken,
  isAuthError,
  SURFACES,
  setAccessToken,
  setRefreshToken,
  withAuthRefresh,
} from "@/lib/repalis";
import { actionResult } from "./utils";

/**
 * Fetch the current customer with automatic token refresh. Throws on any
 * failure (auth or transient) so callers can distinguish the two.
 */
async function fetchCustomer(): Promise<Customer> {
  return withAuthRefresh((options) => getClient().customer.get(options));
}

/**
 * Post-auth bootstrap: store tokens, associate guest cart, invalidate caches.
 * Shared by login, register, and resetPassword.
 */
async function finalizeAuth(token: string, refreshToken: string) {
  await setAccessToken(token);
  await setRefreshToken(refreshToken);

  // Associate guest cart if one exists
  const cartToken = await getCartToken();
  const cartId = await getCartId();
  if (cartToken && cartId) {
    try {
      await getClient().carts.associate(cartId, {
        token,
        cartToken: cartToken,
      });
    } catch {
      // Cart belongs to another user or is invalid — clear stale cookies
      await clearCartCookies();
    }
  }

  updateTag("customer");
  updateTag("cart");
}

async function fetchRepalisSessionUser(): Promise<Customer | null> {
  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get("repalis_session")?.value;
    if (!sessionCookie) return null;

    const baseUrl =
      process.env.REPALIS_API_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      "http://localhost:8000";
    const res = await fetch(`${baseUrl}/v1/users/me`, {
      headers: {
        cookie: `repalis_session=${sessionCookie}`,
      },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      id?: string;
      email?: string;
      first_name?: string | null;
      last_name?: string | null;
    };
    if (!data?.id || !data?.email) return null;
    return {
      id: data.id,
      email: data.email,
      first_name: data.first_name ?? null,
      last_name: data.last_name ?? null,
    } as Customer;
  } catch {
    return null;
  }
}

/**
 * Get the currently authenticated customer. Returns null if not logged in.
 */
export async function getCustomer(): Promise<Customer | null> {
  const token = await getAccessToken();
  if (!token) return fetchRepalisSessionUser();

  try {
    return await fetchCustomer();
  } catch (error) {
    unstable_rethrow(error);
    // Only clear tokens on confirmed auth failures — transient errors (network,
    // 5xx) must not log users out.
    if (isAuthError(error)) {
      await clearAuthCookies();
    }
    return null;
  }
}

/**
 * Reconcile the customer session on the client: refresh an expired JWT when
 * possible, then return the current customer. `refreshed` is true when a
 * transparent token refresh occurred, signalling the client to re-render
 * server components so their data reflects the renewed session. `stale` is true
 * when the customer fetch failed transiently — the caller should keep its
 * current session rather than treat it as logged out.
 */
export async function syncSession(): Promise<{
  customer: Customer | null;
  refreshed: boolean;
  stale?: boolean;
}> {
  const state = await ensureFreshSession();
  if (state === "anonymous" || state === "expired") {
    const repalisUser = await fetchRepalisSessionUser();
    return { customer: repalisUser, refreshed: false };
  }
  if (state === "stale") {
    // The expired JWT couldn't be refreshed due to a transient failure — keep
    // the current client session rather than logging out on a blip.
    return { customer: null, refreshed: false, stale: true };
  }

  try {
    const customer = await fetchCustomer();
    return { customer, refreshed: state === "refreshed" };
  } catch (error) {
    if (isAuthError(error)) {
      await clearAuthCookies();
      return { customer: null, refreshed: false };
    }
    // Transient failure — preserve the session. Still surface a rotation that
    // did occur so the client re-renders server components under the new token.
    return { customer: null, refreshed: state === "refreshed", stale: true };
  }
}

/**
 * Login with email and password.
 * Automatically associates any guest cart with the authenticated user.
 */
export async function login(
  email: string,
  password: string,
): Promise<{
  success: boolean;
  user?: {
    id: string;
    email: string;
    first_name?: string | null;
    last_name?: string | null;
  };
  error?: string;
}> {
  try {
    const result = await getClient().auth.login(
      { email, password },
      await getBuyerIpOptions(),
    );
    await finalizeAuth(result.token, result.refresh_token);
    return { success: true, user: result.user };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Invalid email or password",
    };
  }
}

/**
 * Register a new customer account.
 * Automatically associates any guest cart with the new account.
 */
export async function requestEmailOtp(
  email: string,
): Promise<{ success: boolean; error?: string }> {
  try {
    const opts = await getBuyerIpOptions();
    await getClient().auth.start({}, opts);
    await getClient().auth.requestEmailOtp({ email }, opts);
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to send login code",
    };
  }
}

export async function verifyEmailOtp(code: string): Promise<{
  success: boolean;
  user?: {
    id: string;
    email: string;
    first_name?: string | null;
    last_name?: string | null;
  };
  error?: string;
}> {
  try {
    const opts = await getBuyerIpOptions();
    await getClient().auth.verifyEmailOtp({ code }, opts);
    const result = await getClient().auth.complete(opts);
    if (result?.token && result?.refresh_token) {
      await finalizeAuth(result.token, result.refresh_token);
    } else {
      updateTag("customer");
      updateTag("cart");
    }
    return { success: true, user: result?.user };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Invalid or expired code",
    };
  }
}

/**
 * Register a new customer account via passwordless OTP.
 */
export async function register(params: {
  email: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  metadata?: Record<string, unknown>;
  terms_of_service?: boolean;
}): Promise<{
  success: boolean;
  user?: {
    id: string;
    email: string;
    first_name?: string | null;
    last_name?: string | null;
  };
  error?: string;
}> {
  return requestEmailOtp(params.email);
}

/**
 * Logout the current user.
 */
export async function logout(): Promise<void> {
  const refreshToken = await getRefreshToken();
  if (refreshToken) {
    try {
      await getClient().auth.logout(
        { refresh_token: refreshToken },
        await getBuyerIpOptions(),
      );
    } catch {
      // Non-fatal — token may already be expired/revoked
    }
  }

  await clearAccessToken();
  await clearRefreshToken();
  // Clear every surface's cart — the wholesale cart lives in its own cookie
  // pair and cache tag, so a DTC-only clear would leave it behind for the
  // next session.
  await clearAllCartCookies();
  updateTag("customer");
  // Invalidate both the cart and the checkout (address/delivery) caches for
  // every surface — checkout state is tagged separately, so a cart-only clear
  // would leave the previous buyer's checkout data cached after logout.
  for (const surface of SURFACES) {
    updateTag(`cart${cacheTagSuffix(surface)}`);
    updateTag(`checkout${cacheTagSuffix(surface)}`);
  }
  updateTag("addresses");
  updateTag("credit-cards");
}

export async function updateCustomer(data: {
  first_name?: string;
  last_name?: string;
  email?: string;
}) {
  return actionResult(async () => {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get("repalis_session")?.value;
    if (sessionCookie) {
      const baseUrl =
        process.env.REPALIS_API_URL ||
        process.env.NEXT_PUBLIC_API_URL ||
        "http://localhost:8000";
      const res = await fetch(`${baseUrl}/v1/users/me`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          cookie: `repalis_session=${sessionCookie}`,
        },
        body: JSON.stringify({
          first_name: data.first_name ?? null,
          last_name: data.last_name ?? null,
        }),
        cache: "no-store",
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { detail?: string };
        throw new Error(err.detail || "Failed to update profile");
      }
      const updated = (await res.json()) as {
        id: string;
        email: string;
        first_name?: string | null;
        last_name?: string | null;
      };
      updateTag("customer");
      return {
        customer: {
          id: updated.id,
          email: updated.email,
          first_name: updated.first_name ?? null,
          last_name: updated.last_name ?? null,
        } as Customer,
      };
    }

    let customer;
    try {
      customer = await withAuthRefresh(async (options) => {
        return getClient().customer.update(data, options);
      });
    } catch (error) {
      if (isAuthError(error)) {
        await clearAuthCookies();
      }
      throw error;
    }
    updateTag("customer");
    return { customer };
  }, "Update failed");
}
