import { Suspense } from "react";
import {
  AccountEmptyState,
  AccountSectionHeader,
  AccountSurface,
} from "@/components/account/AccountUi";
import { Info } from "@/components/ui/icons";
import { getBuyerMeters } from "@/lib/data/buyer";

async function UsageContent() {
  const { items: meters } = await getBuyerMeters();

  return (
    <div className="space-y-6">
      <AccountSurface>
        <AccountSectionHeader
          as="h1"
          title="Usage & Meters"
          description="Track your metered API and product usage across sellers."
        />
      </AccountSurface>

      {meters.length === 0 ? (
        <AccountEmptyState
          icon={<Info aria-hidden="true" className="h-5 w-5" />}
          title="No usage meters"
          description="Metered usage for your active plans will appear here."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {meters.map((meter) => (
            <AccountSurface key={meter.id}>
              <h2 className="text-lg font-light text-foreground">
                {meter.meter.name}
              </h2>
              <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
                <div>
                  <dt className="text-muted-foreground">Consumed</dt>
                  <dd className="mt-1 font-normal text-foreground">
                    {meter.consumed_units}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Credited</dt>
                  <dd className="mt-1 font-normal text-foreground">
                    {meter.credited_units}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Balance</dt>
                  <dd className="mt-1 font-normal text-foreground">
                    {meter.balance}
                  </dd>
                </div>
              </dl>
            </AccountSurface>
          ))}
        </div>
      )}
    </div>
  );
}

export default function UsagePage() {
  return (
    <Suspense fallback={null}>
      <UsageContent />
    </Suspense>
  );
}
