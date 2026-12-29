"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { AccountShell } from "@/components/account/AccountShell";
import { AuthShellSkeleton } from "@/components/account/AccountSkeletons";
import {
  AccountField,
  AccountSectionHeader,
  AccountSurface,
  accountAuthInputClassName,
  accountAuthLabelClassName,
  accountInlineLinkClassName,
} from "@/components/account/AccountUi";
import {
  AuthMessage,
  AuthShell,
  AuthSubmitButton,
} from "@/components/account/AuthShell";
import { Button } from "@/components/ui/button";
import {
  ChevronRight,
  CreditCard,
  Heart,
  Mail,
  ShoppingBag,
  User,
} from "@/components/ui/icons";
import { useAuth } from "@/contexts/AuthContext";
import { resolveAccountRedirect } from "@/lib/utils/account-redirect";
import { extractBasePath } from "@/lib/utils/path";

export default function AccountPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const basePath = extractBasePath(pathname);
  const t = useTranslations("account");
  const tc = useTranslations("common");
  const { requestEmailOtp, verifyEmailOtp, isAuthenticated, loading: authLoading } =
    useAuth();

  const redirectUrl = resolveAccountRedirect(
    searchParams.get("redirect"),
    basePath,
  );

  const [email, setEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const result = await requestEmailOtp(email);
    if (result.success) {
      setOtpSent(true);
    } else {
      setError(result.error || t("invalidCredentials"));
    }
    setLoading(false);
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const result = await verifyEmailOtp(otpCode);
    if (result.success) {
      if (redirectUrl) {
        router.push(redirectUrl);
      }
    } else {
      setError(result.error || t("invalidCredentials"));
    }
    setLoading(false);
  };

  if (authLoading) {
    return <AuthShellSkeleton label={tc("loading")} />;
  }

  if (!isAuthenticated) {
    const returnTo = redirectUrl || `${basePath}/account`;
    const apiBase = process.env.NEXT_PUBLIC_API_URL || "";

    return (
      <AuthShell
        title={t("signIn")}
        supportingContent={
          <p>
            {t("dontHaveAccount")}{" "}
            <Link
              href={
                redirectUrl
                  ? `${basePath}/account/register?redirect=${encodeURIComponent(redirectUrl)}`
                  : `${basePath}/account/register`
              }
              className={accountInlineLinkClassName}
            >
              {t("signUp")}
            </Link>
          </p>
        }
      >
        {!otpSent ? (
          <form onSubmit={handleRequestOtp} className="space-y-5">
            {error && <AuthMessage tone="error">{error}</AuthMessage>}

            <AccountField
              type="email"
              spellCheck={false}
              id="email"
              name="email"
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={loading}
              placeholder="you@example.com"
              label={t("email")}
              className={accountAuthInputClassName}
              labelClassName={accountAuthLabelClassName}
              leadingIcon={<Mail aria-hidden="true" className="h-4 w-4" />}
            />

            <AuthSubmitButton disabled={loading}>
              {loading ? t("signingIn") : t("signIn")}
            </AuthSubmitButton>

            <div className="relative py-1">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-border" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-background px-2 text-muted-foreground">or</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Button
                type="button"
                variant="outline"
                asChild
              >
                <a
                  href={`${apiBase}/v1/integrations/google/login?return_to=${encodeURIComponent(returnTo)}`}
                >
                  Google
                </a>
              </Button>
              <Button
                type="button"
                variant="outline"
                asChild
              >
                <a
                  href={`${apiBase}/v1/integrations/github/login?return_to=${encodeURIComponent(returnTo)}`}
                >
                  GitHub
                </a>
              </Button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-5">
            {error && <AuthMessage tone="error">{error}</AuthMessage>}
            <p className="text-body font-light text-muted-foreground">
              We sent a 6-digit login code to <strong className="font-normal text-foreground">{email}</strong>.
            </p>

            <AccountField
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              id="otp-code"
              name="code"
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value)}
              required
              disabled={loading}
              placeholder="123456"
              label="Verification code"
              className={accountAuthInputClassName}
              labelClassName={accountAuthLabelClassName}
            />

            <AuthSubmitButton disabled={loading}>
              {loading ? t("signingIn") : "Verify & Sign In"}
            </AuthSubmitButton>

            <div className="flex justify-between text-sm">
              <button
                type="button"
                onClick={() => {
                  setOtpSent(false);
                  setOtpCode("");
                  setError(null);
                }}
                className={accountInlineLinkClassName}
              >
                Change email
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => void requestEmailOtp(email)}
                className={accountInlineLinkClassName}
              >
                Resend code
              </button>
            </div>
          </form>
        )}
      </AuthShell>
    );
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
