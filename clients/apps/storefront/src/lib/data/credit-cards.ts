"use server";

import type { CreditCard } from "@/lib/repalis/sdk";
import { updateTag } from "next/cache";
import { cookies } from "next/headers";
import { actionResult } from "./utils";

function getApiBaseUrl(): string {
  return (
    process.env.REPALIS_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://localhost:8000"
  );
}

interface BuyerPaymentMethodItem {
  id: string;
  processor: string;
  type: string;
  method_metadata?: {
    brand?: string | null;
    last4?: string | null;
    exp_month?: number;
    exp_year?: number;
  };
}

export async function getCreditCards(): Promise<{ data: CreditCard[] }> {
  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get("repalis_session")?.value;
    if (!sessionCookie) return { data: [] };

    const res = await fetch(
      `${getApiBaseUrl()}/v1/buyer/payment-methods?limit=50`,
      {
        headers: { cookie: `repalis_session=${sessionCookie}` },
        cache: "no-store",
      },
    );
    if (!res.ok) return { data: [] };

    const payload = (await res.json()) as {
      items?: BuyerPaymentMethodItem[];
    };
    const items = payload.items ?? [];
    const cards: CreditCard[] = items.map((pm) => ({
      id: pm.id,
      brand: pm.method_metadata?.brand || pm.type || pm.processor,
      last4: pm.method_metadata?.last4 || "••••",
      month: pm.method_metadata?.exp_month ?? 12,
      year: pm.method_metadata?.exp_year ?? 2099,
      name: pm.processor === "razorpay" ? "Razorpay" : "Stripe",
      default: false,
    })) as unknown as CreditCard[];

    return { data: cards };
  } catch {
    return { data: [] };
  }
}

export async function deleteCreditCard(id: string) {
  return actionResult(async () => {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get("repalis_session")?.value;
    if (!sessionCookie) {
      throw new Error("Not authenticated");
    }

    const res = await fetch(
      `${getApiBaseUrl()}/v1/buyer/payment-methods/${encodeURIComponent(id)}`,
      {
        method: "DELETE",
        headers: { cookie: `repalis_session=${sessionCookie}` },
        cache: "no-store",
      },
    );
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { detail?: string };
      throw new Error(err.detail || "Failed to delete payment method");
    }
    updateTag("credit-cards");
    return {};
  }, "Failed to delete payment method");
}
