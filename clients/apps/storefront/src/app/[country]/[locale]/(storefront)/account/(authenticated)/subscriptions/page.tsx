import { Suspense } from "react";
import {
  AccountEmptyState,
  AccountPill,
  AccountSectionHeader,
  AccountSurface,
} from "@/components/account/AccountUi";
import { CreditCard } from "@/components/ui/icons";
import { getBuyerSubscriptions } from "@/lib/data/buyer";
import { formatMoney } from "@/lib/repalis/sdk";
import { formatDateTime } from "@/lib/utils/format";

async function SubscriptionsContent() {
  const { items: subscriptions } = await getBuyerSubscriptions();

  return (
    <div className="space-y-6">
      <AccountSurface>
        <AccountSectionHeader
          as="h1"
          title="Subscriptions"
          description="Active and past recurring plans across all sellers."
        />
      </AccountSurface>

      {subscriptions.length === 0 ? (
        <AccountEmptyState
          icon={<CreditCard aria-hidden="true" className="h-5 w-5" />}
          title="No subscriptions yet"
          description="Recurring plans you subscribe to will appear here."
        />
      ) : (
        <div className="space-y-4">
          {subscriptions.map((sub) => (
            <AccountSurface key={sub.id}>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-light text-foreground">
                      {sub.product.name}
                    </h2>
                    <AccountPill>{sub.status}</AccountPill>
                  </div>
                  <p className="text-sm font-light text-muted-foreground">
                    {sub.product.organization.name} · {sub.recurring_interval}
                  </p>
                  {sub.current_period_end && (
                    <p className="text-xs font-light text-muted-foreground">
                      Current period ends {formatDateTime(sub.current_period_end)}
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-lg font-light text-foreground">
                    {formatMoney(sub.amount / 100, sub.currency.toUpperCase())}
                  </p>
                  <p className="text-xs font-light text-muted-foreground">
                    per {sub.recurring_interval}
                  </p>
                </div>
              </div>
            </AccountSurface>
          ))}
        </div>
      )}
    </div>
  );
}

export default function SubscriptionsPage() {
  return (
    <Suspense fallback={null}>
      <SubscriptionsContent />
    </Suspense>
  );
}
