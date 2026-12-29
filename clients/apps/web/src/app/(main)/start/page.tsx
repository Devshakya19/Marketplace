import { getLastVisitedOrg } from '@/utils/cookies'
import { getAuthenticatedUser, getUserOrganizations } from '@/utils/user'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

/**
 * An authenticated user is automatically redirected to this page when accessing `/` instead of seeing the landing page.
 * This is done in [`next.config.mjs`](../../../next.config.mjs).
 *
 * This page aims at determining where to redirect an authenticated user:
 * - If the user has no organizations (global buyer), redirect to buyer onboarding (if terms not accepted) or Storefront.
 * - If the user has organizations and a last visited organization, redirect them to that organization's dashboard.
 * - Otherwise, redirect them to the first organization's dashboard.
 */

export default async function Page() {
  const userOrganizations = await getUserOrganizations()

  if (userOrganizations.length === 0) {
    const user = await getAuthenticatedUser()
    if (user && !user.accepted_terms_of_service) {
      redirect('/onboarding/buyer')
    }
    const storefrontUrl =
      process.env.NEXT_PUBLIC_STOREFRONT_URL || 'http://localhost:3001'
    const country = (user?.country || 'US').toLowerCase()
    redirect(`${storefrontUrl}/${country}/en`)
  }

  const lastVisitedOrg = getLastVisitedOrg(await cookies(), userOrganizations)
  const organization = lastVisitedOrg ?? userOrganizations[0]
  redirect(`/dashboard/${organization.slug}`)
}
