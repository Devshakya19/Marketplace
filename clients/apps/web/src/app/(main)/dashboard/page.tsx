import { getLastVisitedOrg } from '@/utils/cookies'
import { getAuthenticatedUser, getUserOrganizations } from '@/utils/user'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>
}) {
  const userOrganizations = await getUserOrganizations()
  const params = await searchParams
  const query = new URLSearchParams(params).toString()
  const qs = query ? `?${query}` : ''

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
  const organization = lastVisitedOrg ? lastVisitedOrg : userOrganizations[0]
  redirect(`/dashboard/${organization.slug}${qs}`)
}
