"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { AccountShell } from "@/components/account/AccountShell";
import { AuthShellSkeleton } from "@/components/account/AccountSkeletons";
import { AccountSectionHeader, AccountSurface } from "@/components/account/AccountUi";
import {
  ChevronRight,
  CreditCard,
  Heart,
  ShoppingBag,
  User,
} from "@/components/ui/icons";
import { useAuth } from "@/contexts/AuthContext";
import { resolveAccountRedirect } from "@/lib/utils/account-redirect";
import { extractBasePath } from "@/lib/utils/path";

export default function AccountPage() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const basePath = extractBasePath(pathname);
  const t = useTranslations("account");
  const { isAuthenticated, loading: authLoading } = useAuth();

  const redirectUrl = resolveAccountRedirect(
    searchParams.get("redirect"),
    basePath,
  );

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      const webBase =
        process.env.NEXT_PUBLIC_FRONTEND_URL || "http://localhost:3000";
      const target = `${window.location.origin}${redirectUrl || pathname}`;
      window.location.href = `${webBase}/auth?return_to=${encodeURIComponent(target)}`;
    }
  }, [authLoading, isAuthenticated, pathname, redirectUrl]);

  if (authLoading || !isAuthenticated) {
    return <AuthShellSkeleton label={t("signIn")} />;
  }

  const sections = [
    {
      href: "/account/orders",
      title: t("orderHistory"),
      description: t("orderHistoryDescription"),
      icon: ShoppingBag,
    },
    {
      href: "/account/subscriptions",
      title: "Subscriptions",
      description: "Manage recurring plans across all sellers.",
      icon: CreditCard,
    },
    {
      href: "/account/wishlist",
      title: t("wishlist"),
      description: t("wishlist"),
      icon: Heart,
    },
    {
      href: "/account/credit-cards",
      title: t("paymentMethods"),
      description: t("paymentMethodsDescription"),
      icon: CreditCard,
    },
    {
      href: "/account/profile",
      title: t("profile"),
      description: t("profileDescription"),
      icon: User,
    },
  ];

  return (
    <AccountShell>
      <div className="space-y-6">
        <AccountSurface>
          <AccountSectionHeader as="h1" title={t("accountOverview")} />
        </AccountSurface>

        <div className="grid gap-5 lg:grid-cols-2">
          {sections.map((section) => (
            <Link
              key={section.href}
              href={`${basePath}${section.href}`}
              className="group flex items-start gap-4 border border-border bg-background p-5 text-foreground transition-colors hover:border-foreground focus-visible:border-foreground focus-visible:outline-none sm:p-7"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-muted text-foreground">
                <section.icon aria-hidden="true" className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-xl font-light tracking-tight text-foreground">
                  {section.title}
                </h2>
                <p className="mt-2 text-body font-light text-muted-foreground">
                  {section.description}
                </p>
              </div>
              <ChevronRight
                aria-hidden="true"
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground"
              />
            </Link>
          ))}
        </div>
      </div>
    </AccountShell>
  );
}
