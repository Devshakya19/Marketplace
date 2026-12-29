"use server";

import { createClient, type operations } from "@repalis/client";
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

async function getRepalisBuyerClient() {
  const baseUrl =
    process.env.REPALIS_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://127.0.0.1:8000";
  const cookieStore = await cookies();
  const cookieHeader = cookieStore
    .getAll()
    .map((c) => `${c.name}=${c.value}`)
    .join("; ");

  return createClient(baseUrl, undefined, cookieHeader ? { cookie: cookieHeader } : undefined);
}

const EMPTY_PAGINATION = { total_count: 0, max_page: 0 };

export async function getBuyerOrders(
  page = 1,
  limit = 20,
): Promise<BuyerOrdersResponse> {
  try {
    const client = await getRepalisBuyerClient();
    const { data, error } = await client.GET("/v1/buyer/orders", {
      params: { query: { page, limit } },
    });
    if (error || !data) {
      return { items: [], pagination: EMPTY_PAGINATION };
    }
    return data;
  } catch {
    return { items: [], pagination: EMPTY_PAGINATION };
  }
}

export async function getBuyerOrder(id: string): Promise<BuyerOrder | null> {
  try {
    const client = await getRepalisBuyerClient();
    const { data, error } = await client.GET("/v1/buyer/orders/{id}", {
      params: { path: { id } },
    });
    if (error || !data) return null;
    return data;
  } catch {
    return null;
  }
}

export async function getBuyerSubscriptions(
  page = 1,
  limit = 20,
): Promise<BuyerSubscriptionsResponse> {
  try {
    const client = await getRepalisBuyerClient();
    const { data, error } = await client.GET("/v1/buyer/subscriptions", {
      params: { query: { page, limit } },
    });
    if (error || !data) {
      return { items: [], pagination: EMPTY_PAGINATION };
    }
    return data;
  } catch {
    return { items: [], pagination: EMPTY_PAGINATION };
  }
}

export async function getBuyerBenefitGrants(
  page = 1,
  limit = 50,
): Promise<BuyerBenefitGrantsResponse> {
  try {
    const client = await getRepalisBuyerClient();
    const { data, error } = await client.GET("/v1/buyer/benefit-grants", {
      params: { query: { page, limit } },
    });
    if (error || !data) {
      return { items: [], pagination: EMPTY_PAGINATION };
    }
    return data;
  } catch {
    return { items: [], pagination: EMPTY_PAGINATION };
  }
}

export async function getBuyerMeters(
  page = 1,
  limit = 20,
): Promise<BuyerMetersResponse> {
  try {
    const client = await getRepalisBuyerClient();
    const { data, error } = await client.GET("/v1/buyer/meters", {
      params: { query: { page, limit } },
    });
    if (error || !data) {
      return { items: [], pagination: EMPTY_PAGINATION };
    }
    return data;
  } catch {
    return { items: [], pagination: EMPTY_PAGINATION };
  }
}

export async function getBuyerWallets(
  page = 1,
  limit = 20,
): Promise<BuyerWalletsResponse> {
  try {
    const client = await getRepalisBuyerClient();
    const { data, error } = await client.GET("/v1/buyer/wallets", {
      params: { query: { page, limit } },
    });
    if (error || !data) {
      return { items: [], pagination: EMPTY_PAGINATION };
    }
    return data;
  } catch {
    return { items: [], pagination: EMPTY_PAGINATION };
  }
}
