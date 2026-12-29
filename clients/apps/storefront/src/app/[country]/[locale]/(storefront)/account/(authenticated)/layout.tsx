import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AccountShellLoading } from "@/components/account/AccountSectionLoading";
import { AuthenticatedAccountShell } from "@/components/account/AuthenticatedAccountShell";
import { REQUEST_PATHNAME_HEADER, REQUEST_SEARCH_HEADER } from "@/i18n/routing";
import { getAccessToken, getRefreshToken } from "@/lib/repalis";
import {
  buildAccountLoginHref,
  resolveAccountRedirect,
} from "@/lib/utils/account-redirect";

interface AuthenticatedAccountLayoutProps {
  children: React.ReactNode;
  params: Promise<{ country: string; locale: string }>;
}

export default function AuthenticatedAccountLayout(
  props: AuthenticatedAccountLayoutProps,
) {
  // The fallback is the account page's shape, not nothing: an empty main
  // would pull the footer up into view until the session is read, and the
  // page would then push it back down.
  return (
    <Suspense fallback={<AccountShellLoading />}>
      <AuthenticatedAccountLayoutContent {...props} />
    </Suspense>
  );
}

export async function AuthenticatedAccountLayoutContent({
  children,
  params,
}: AuthenticatedAccountLayoutProps) {
  const [
    { country, locale },
    requestHeaders,
    cookieStore,
    accessToken,
    refreshToken,
  ] = await Promise.all([
    params,
    headers(),
    cookies(),
    getAccessToken(),
    getRefreshToken(),
  ]);

  const basePath = `/${country}/${locale}`;
  const pathname = requestHeaders.get(REQUEST_PATHNAME_HEADER);
  const search = requestHeaders.get(REQUEST_SEARCH_HEADER);
  const requestedPath = `${pathname ?? ""}${search?.startsWith("?") ? search : ""}`;
  const returnTo = resolveAccountRedirect(requestedPath, basePath);
  const loginHref = buildAccountLoginHref(basePath, returnTo);
  const hasUserSession = Boolean(cookieStore.get("repalis_session")?.value);

  // A refresh token or Repalis user session cookie is a valid credential.
  if (!accessToken && !refreshToken && !hasUserSession) redirect(loginHref);

  return (
    <AuthenticatedAccountShell loginHref={loginHref}>
      {children}
    </AuthenticatedAccountShell>
  );
}
