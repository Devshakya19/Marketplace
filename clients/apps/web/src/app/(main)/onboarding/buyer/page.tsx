'use client'

import { useAuth } from '@/hooks'
import { useUpdateUser } from '@/hooks/queries/user'
import { RepalisLogotype } from '@/components/Layout/Public/RepalisLogotype'
import { Button } from '@repalis/orbit'
import Input from '@repalis/ui/components/atoms/Input'
import { Checkbox } from '@repalis/ui/components/ui/checkbox'
import { useState } from 'react'

export default function BuyerOnboardingPage() {
  const { currentUser } = useAuth()
  const updateUser = useUpdateUser()

  const [firstName, setFirstName] = useState(currentUser?.first_name ?? '')
  const [lastName, setLastName] = useState(currentUser?.last_name ?? '')
  const [country, setCountry] = useState(currentUser?.country ?? 'US')
  const [acceptedTerms, setAcceptedTerms] = useState(
    currentUser?.accepted_terms_of_service ?? false,
  )
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!firstName.trim()) {
      setError('Please enter your first name.')
      return
    }
    if (!acceptedTerms) {
      setError('Please accept the Terms of Service to continue.')
      return
    }

    setSubmitting(true)
    try {
      const res = await updateUser.mutateAsync({
        first_name: firstName.trim(),
        last_name: lastName.trim() || null,
        country: country.trim().toUpperCase() || 'US',
        accepted_terms_of_service: true,
      })
      if (res.error) {
        setError('Could not save your profile. Please try again.')
        setSubmitting(false)
        return
      }
      const storefrontUrl =
        process.env.NEXT_PUBLIC_STOREFRONT_URL || 'http://localhost:3001'
      window.location.href = `${storefrontUrl}/${country.toLowerCase()}/en`
    } catch {
      setError('Something went wrong. Please try again.')
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen w-full items-center justify-center px-4 py-12">
      <div className="dark:bg-repalis-900 w-full max-w-md rounded-3xl bg-gray-50 p-8 md:p-10">
        <div className="mb-6 flex flex-col gap-3">
          <RepalisLogotype logoVariant="icon" size={32} />
          <h1 className="text-2xl font-medium">Complete your buyer profile</h1>
          <p className="dark:text-repalis-400 text-sm text-gray-500">
            Tell us a bit about yourself before exploring Repalis Marketplace.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          {error && (
            <p className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-500">
              {error}
            </p>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium" htmlFor="first_name">
                First name
              </label>
              <Input
                id="first_name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="Rahul"
                required
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium" htmlFor="last_name">
                Last name
              </label>
              <Input
                id="last_name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Sharma"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium" htmlFor="country">
              Country / Region
            </label>
            <select
              id="country"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="dark:bg-repalis-800 dark:border-repalis-700 h-10 rounded-xl border border-gray-200 bg-white px-3 text-sm"
            >
              <option value="US">United States (USD)</option>
              <option value="IN">India (INR)</option>
              <option value="GB">United Kingdom (GBP)</option>
              <option value="DE">Germany (EUR)</option>
              <option value="FR">France (EUR)</option>
              <option value="CA">Canada (CAD)</option>
              <option value="AU">Australia (AUD)</option>
              <option value="JP">Japan (JPY)</option>
            </select>
          </div>

          <label className="flex cursor-pointer items-start gap-3 text-sm">
            <Checkbox
              checked={acceptedTerms}
              onCheckedChange={(checked) => setAcceptedTerms(Boolean(checked))}
            />
            <span className="dark:text-repalis-400 text-gray-600">
              I agree to the Repalis Terms of Service and Privacy Policy.
            </span>
          </label>

          <Button type="submit" loading={submitting} fullWidth>
            Continue to Marketplace
          </Button>
        </form>
      </div>
    </div>
  )
}
