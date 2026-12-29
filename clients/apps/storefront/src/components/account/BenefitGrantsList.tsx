"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { BuyerBenefitGrantsResponse } from "@/lib/data/buyer";
import { AccountPill } from "./AccountUi";

type BenefitGrantItem = BuyerBenefitGrantsResponse["items"][number];

export function BenefitGrantsList({
  grants,
}: {
  grants: BenefitGrantItem[];
}) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (grants.length === 0) {
    return null;
  }

  const copyLicenseKey = async (id: string, key: string) => {
    try {
      await navigator.clipboard.writeText(key);
      setCopiedId(id);
      toast.success("License key copied");
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 2000);
    } catch {
      toast.error("Failed to copy license key");
    }
  };

  return (
    <div className="space-y-4">
      {grants.map((grant) => {
        const props = grant.properties as Record<string, unknown> | undefined;
        const licenseKey =
          typeof props?.display_key === "string"
            ? props.display_key
            : typeof props?.key === "string"
              ? props.key
              : null;

        return (
          <div
            key={grant.id}
            className="flex flex-col gap-3 border border-border bg-background p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-body font-normal text-foreground">
                  {grant.benefit.description}
                </span>
                <AccountPill>{grant.benefit.type}</AccountPill>
              </div>
              {licenseKey && (
                <p className="font-mono text-sm text-muted-foreground break-all">
                  {licenseKey}
                </p>
              )}
            </div>

            {licenseKey && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void copyLicenseKey(grant.id, licenseKey)}
              >
                {copiedId === grant.id ? "Copied" : "Copy Key"}
              </Button>
            )}
          </div>
        );
      })}
    </div>
  );
}
