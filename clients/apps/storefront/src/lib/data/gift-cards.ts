"use server";

import type { GiftCard } from "@/lib/repalis/sdk";
import { getClient, isGiftCardsEnabled, withAuthRefresh } from "@/lib/repalis";
import { withFallback } from "./utils";

export async function getGiftCards() {
  if (!isGiftCardsEnabled()) {
    return { data: [] } as { data: GiftCard[] };
  }
  return withFallback(
    async () => {
      return withAuthRefresh(async (options) => {
        return getClient().customer.giftCards.list(undefined, options);
      });
    },
    { data: [] } as { data: GiftCard[] },
  );
}

export async function getGiftCard(id: string) {
  if (!isGiftCardsEnabled()) {
    return null;
  }
  return withFallback(async () => {
    return withAuthRefresh(async (options) => {
      return getClient().customer.giftCards.get(id, options);
    });
  }, null);
}
