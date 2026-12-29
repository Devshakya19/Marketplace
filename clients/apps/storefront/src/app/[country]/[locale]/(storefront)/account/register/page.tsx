"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import {
  AccountField,
  accountAuthInputClassName,
  accountAuthLabelClassName,
  accountInlineLinkClassName,
} from "@/components/account/AccountUi";
import {
  AuthMessage,
  AuthShell,
  AuthSubmitButton,
} from "@/components/account/AuthShell";
import { PolicyConsent } from "@/components/policy/PolicyConsent";
import { Mail, User } from "@/components/ui/icons";
import { useAuth } from "@/contexts/AuthContext";
import { resolveAccountRedirect } from "@/lib/utils/account-redirect";
import { extractBasePath } from "@/lib/utils/path";

export default function RegisterPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const basePath = extractBasePath(pathname);
  const destination =
    resolveAccountRedirect(searchParams.get("redirect"), basePath) ??
    `${basePath}/account`;
  const t = useTranslations("register");
  const ta = useTranslations("account");
  const { register, verifyEmailOtp, isAuthenticated, loading: authLoading } =
    useAuth();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [policyConsent, setPolicyConsent] = useState(false);
  const [policyError, setPolicyError] = useState(false);

  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      router.push(destination);
    }
  }, [authLoading, isAuthenticated, router, destination]);
  if (authLoading || isAuthenticated) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!policyConsent) {
      setPolicyError(true);
      setError(ta("policyConsentRequired"));
      document
        .getElementById("policy-consent")
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
      document.getElementById("policy-consent")?.focus();
      return;
    }

    setSubmitting(true);

    try {
      const result = await register({
        email,
        ...(firstName && { first_name: firstName }),
        ...(lastName && { last_name: lastName }),
        terms_of_service: policyConsent,
      });
      if (result.success) {
        setOtpSent(true);
      } else {
        setError(result.error || t("registrationFailed"));
      }
    } catch {
      setError(t("unexpectedError"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const result = await verifyEmailOtp(otpCode);
      if (result.success) {
        router.push(destination);
      } else {
        setError(result.error || t("registrationFailed"));
      }
    } catch {
      setError(t("unexpectedError"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title={t("createAccount")}
      supportingContent={
        <p>
          {t("alreadyHaveAccount")}{" "}
          <Link
            href={`${basePath}/account`}
            className={accountInlineLinkClassName}
          >
            {t("signIn")}
          </Link>
        </p>
      }
    >
      {!otpSent ? (
        <form onSubmit={handleSubmit} className="space-y-5">
          {error && <AuthMessage tone="error">{error}</AuthMessage>}

          <div className="grid gap-5 sm:grid-cols-2">
            <AccountField
              type="text"
              id="firstName"
              autoComplete="given-name"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              required
              disabled={submitting}
              placeholder={t("firstNamePlaceholder")}
              label={t("firstName")}
              className={accountAuthInputClassName}
              labelClassName={accountAuthLabelClassName}
              leadingIcon={<User aria-hidden="true" className="h-4 w-4" />}
            />
            <AccountField
              type="text"
              id="lastName"
              autoComplete="family-name"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              required
              disabled={submitting}
              placeholder={t("lastNamePlaceholder")}
              label={t("lastName")}
              className={accountAuthInputClassName}
              labelClassName={accountAuthLabelClassName}
            />
          </div>

          <AccountField
            type="email"
            autoComplete="email"
            inputMode="email"
            spellCheck={false}
            id="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            disabled={submitting}
            placeholder={t("emailPlaceholder")}
            label={ta("email")}
            className={accountAuthInputClassName}
            labelClassName={accountAuthLabelClassName}
            leadingIcon={<Mail aria-hidden="true" className="h-4 w-4" />}
          />

          <PolicyConsent
            checked={policyConsent}
            onCheckedChange={(checked) => {
              setPolicyConsent(checked);
              if (checked) setPolicyError(false);
            }}
            error={policyError}
          />

          <AuthSubmitButton disabled={submitting}>
            {submitting ? t("creatingAccount") : t("createAccount")}
          </AuthSubmitButton>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp} className="space-y-5">
          {error && <AuthMessage tone="error">{error}</AuthMessage>}
          <p className="text-body font-light text-muted-foreground">
            We sent a 6-digit verification code to{" "}
            <strong className="font-normal text-foreground">{email}</strong>.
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
            disabled={submitting}
            placeholder="123456"
            label="Verification code"
            className={accountAuthInputClassName}
            labelClassName={accountAuthLabelClassName}
          />

          <AuthSubmitButton disabled={submitting}>
            {submitting ? t("creatingAccount") : "Verify & Create Account"}
          </AuthSubmitButton>
        </form>
      )}
    </AuthShell>
  );
}
