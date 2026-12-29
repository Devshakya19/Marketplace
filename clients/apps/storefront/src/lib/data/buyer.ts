"use server";

import type { operations } from "@repalis/client";
import { cookies } from "next/headers";

type BuyerOrdersResponse =
  operations["buyer:list_orders"]["responses"][200]["content"]["application/json"];
type BuyerOrder =
  operations["buyer:get_order"]["responses"][200]["content"]["application/json"];
type BuyerSubscriptionsResponse =
  operations["buyer:list_subscriptions"]["responses"][200]["content"]["application/json"];
type BuyerBenefitGrantsResponse =
  operations["buyer:list_benefit_grants"]["responses"][200]["content"]["application/json"];
type BuyerMetersResponse =
  operations["buyer:list_meters"]["responses"][200]["content"]["application/json"];
type BuyerWalletsResponse =
  operations["buyer:list_wallets"]["responses"][200]["content"]["application/json"];

export type {
  BuyerOrder,
  BuyerOrdersResponse,
  BuyerSubscriptionsResponse,
  BuyerBenefitGrantsResponse,
  BuyerMetersResponse,
  BuyerWalletsResponse,
};

async function buyerGet<T>(path: string): Promise<T | null> {
  const baseUrl =
    process.env.REPALIS_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://localhost:8000";
  const cookieStore = await cookies();
  const cookieHeader = cookieStore
    .getAll()
    .map((c) => `${c.name}=${c.value}`)
    .join("; ");

  const res = await fetch(`${baseUrl}${path}`, {
    headers: cookieHeader ? { cookie: cookieHeader } : undefined,
    cache: "no-store",
  });
  if (!res.ok) return null;
  return (await res.json()) as T;
}

const EMPTY_PAGINATION = { total_count: 0, max_page: 0 };

export async function getBuyerOrders(
  page = 1,
  limit = 20,
): Promise<BuyerOrdersResponse> {
  try {
    const data = await buyerGet<BuyerOrdersResponse>(
      `/v1/buyer/orders?page=${page}&limit=${limit}`,
    );
    return data ?? { items: [], pagination: EMPTY_PAGINATION };
  } catch {
    return { items: [], pagination: EMPTY_PAGINATION };
  }
}

export async function getBuyerOrder(id: string): Promise<BuyerOrder | null> {
  try {
    return await buyerGet<BuyerOrder>(
      `/v1/buyer/orders/${encodeURIComponent(id)}`,
    );
  } catch {
    return null;
  }
}

export async function getBuyerSubscriptions(
  page = 1,
  limit = 20,
): Promise<BuyerSubscriptionsResponse> {
  try {
    const data = await buyerGet<BuyerSubscriptionsResponse>(
      `/v1/buyer/subscriptions?page=${page}&limit=${limit}`,
    );
    return data ?? { items: [], pagination: EMPTY_PAGINATION };
  } catch {
    return { items: [], pagination: EMPTY_PAGINATION };
  }
}

export async function getBuyerBenefitGrants(
  page = 1,
  limit = 50,
): Promise<BuyerBenefitGrantsResponse> {
  try {
    const data = await buyerGet<BuyerBenefitGrantsResponse>(
      `/v1/buyer/benefit-grants?page=${page}&limit=${limit}`,
    );
    return data ?? { items: [], pagination: EMPTY_PAGINATION };
  } catch {
    return { items: [], pagination: EMPTY_PAGINATION };
  }
}

export async function getBuyerMeters(
  page = 1,
  limit = 20,
): Promise<BuyerMetersResponse> {
  try {
    const data = await buyerGet<BuyerMetersResponse>(
      `/v1/buyer/meters?page=${page}&limit=${limit}`,
    );
    return data ?? { items: [], pagination: EMPTY_PAGINATION };
  } catch {
    return { items: [], pagination: EMPTY_PAGINATION };
  }
}

export async function getBuyerWallets(
  page = 1,
  limit = 20,
): Promise<BuyerWalletsResponse> {
  try {
    const data = await buyerGet<BuyerWalletsResponse>(
      `/v1/buyer/wallets?page=${page}&limit=${limit}`,
    );
    return data ?? { items: [], pagination: EMPTY_PAGINATION };
  } catch {
    return { items: [], pagination: EMPTY_PAGINATION };
  }
}

export async function getBuyerOrderReceipt(
  orderId: string,
): Promise<{ status: "ready"; url: string } | { status: "pending" } | { status: "error"; error: string }> {
  try {
    const baseUrl =
      process.env.REPALIS_API_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      "http://localhost:8000";
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get("repalis_session")?.value;
    if (!sessionCookie) {
      return { status: "error", error: "Please sign in to download your receipt." };
    }
    const res = await fetch(
      `${baseUrl}/v1/buyer/orders/${encodeURIComponent(orderId)}/receipt`,
      {
        headers: { cookie: `repalis_session=${sessionCookie}` },
        cache: "no-store",
      },
    );
    if (res.status === 202) {
      return { status: "pending" };
    }
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { detail?: string };
      return { status: "error", error: err.detail || "Receipt is not available yet." };
    }
    const data = (await res.json()) as { url?: string };
    if (!data?.url) {
      return { status: "error", error: "Receipt URL missing." };
    }
    return { status: "ready", url: data.url };
  } catch (err) {
    return {
      status: "error",
      error: err instanceof Error ? err.message : "Could not load receipt.",
    };
  }
}

export async function getBuyerOrderInvoice(
  orderId: string,
): Promise<{ status: "ready"; url: string } | { status: "pending" } | { status: "error"; error: string }> {
  try {
    const baseUrl =
      process.env.REPALIS_API_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      "http://localhost:8000";
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get("repalis_session")?.value;
    if (!sessionCookie) {
      return { status: "error", error: "Please sign in to download your invoice." };
    }
    const headers = { cookie: `repalis_session=${sessionCookie}` };
    const res = await fetch(
      `${baseUrl}/v1/buyer/orders/${encodeURIComponent(orderId)}/invoice`,
      { headers, cache: "no-store" },
    );
    if (res.ok) {
      const data = (await res.json()) as { url?: string };
      if (data?.url) return { status: "ready", url: data.url };
    }
    if (res.status === 404) {
      const genRes = await fetch(
        `${baseUrl}/v1/buyer/orders/${encodeURIComponent(orderId)}/invoice`,
        { method: "POST", headers, cache: "no-store" },
      );
      if (genRes.status === 202) {
        return { status: "pending" };
      }
      const err = (await genRes.json().catch(() => ({}))) as { detail?: string };
      return { status: "error", error: err.detail || "Invoice generation failed." };
    }
    const err = (await res.json().catch(() => ({}))) as { detail?: string };
    return { status: "error", error: err.detail || "Invoice is not available." };
  } catch (err) {
    return {
      status: "error",
      error: err instanceof Error ? err.message : "Could not load invoice.",
    };
  }
}
