import { OmniSearch } from '@/components/Search/OmniSearch'
import { useOrganizationAccount, useTransactionsSummary } from '@/hooks/queries'
import { schemas } from '@repalis/client'
import { formatCurrency } from '@repalis/currency'
import {
  Button,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@repalis/orbit'
import { Box } from '@repalis/orbit/Box'
import { ChartNoAxesColumn, Search, Wallet } from '@repalis/orbit/icons'
import Link from 'next/link'
import { ReactNode, useEffect, useState } from 'react'

const COUNT_UP_DURATION_MS = 450

function useAnimatedAmount(target: number | null, active: boolean): number {
  const [animatedValue, setAnimatedValue] = useState(0)

  useEffect(() => {
    if (!active || target === null || target <= 0) {
      return
    }

    let rafId = 0
    const start = performance.now()

    const step = (now: number) => {
      const progress = Math.min((now - start) / COUNT_UP_DURATION_MS, 1)
      const eased = 1 - Math.pow(1 - progress, 3)
      setAnimatedValue(Math.round(target * eased))
      if (progress < 1) {
        rafId = requestAnimationFrame(step)
      }
    }

    rafId = requestAnimationFrame(step)
    return () => cancelAnimationFrame(rafId)
  }, [active, target])

  if (!active || target === null || target <= 0) {
    return target ?? 0
  }
  return animatedValue
}

const PayoutQuickLink = ({
  organizationId,
  defaultCurrency,
  href,
}: {
  organizationId: string
  defaultCurrency: string
  href: string
}) => {
  const [hovered, setHovered] = useState(false)
  const { data: account } = useOrganizationAccount(organizationId)
  const { data: summary } = useTransactionsSummary(account?.id ?? '')

  const availableAmount = summary?.available_balance.amount ?? 0
  const currency =
    availableAmount > 0
      ? (summary?.available_balance.currency ??
        account?.currency ??
        defaultCurrency ??
        'usd')
      : (defaultCurrency ?? 'usd')
  const animatedAmount = useAnimatedAmount(availableAmount, hovered)
  const formattedAmount = formatCurrency('compact')(animatedAmount, currency)

  return (
    <Link
      href={href}
      aria-label={`Payout (${formattedAmount})`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      className={`dark:hover:bg-repalis-700 focus-visible:ring-ring inline-flex h-8 items-center justify-start overflow-hidden rounded-full text-black transition-all duration-300 ease-out hover:bg-gray-200 focus-visible:ring-2 focus-visible:outline-none dark:text-white ${
        hovered
          ? 'max-w-56 bg-gray-100 px-3 dark:bg-repalis-800'
          : 'max-w-8 px-2'
      }`}
    >
      <Wallet
        className={`h-4 w-4 shrink-0 transition-transform duration-300 ease-out ${
          hovered ? '-translate-x-0.5' : 'translate-x-0'
        }`}
      />
      <span
        className={`inline-flex items-center gap-1.5 overflow-hidden whitespace-nowrap text-xs font-medium transition-all duration-300 ease-out ${
          hovered
            ? 'ml-1.5 max-w-44 translate-x-0 opacity-100'
            : 'ml-0 max-w-0 translate-x-2 opacity-0'
        }`}
      >
        <span>Payout</span>
        <span className="dark:text-repalis-300 font-semibold tabular-nums text-gray-600">
          {formattedAmount}
        </span>
      </span>
    </Link>
  )
}

const QuickAction = ({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) => (
  <Tooltip>
    <TooltipTrigger asChild>{children}</TooltipTrigger>
    <TooltipContent>{label}</TooltipContent>
  </Tooltip>
)

const QuickLink = ({
  label,
  href,
  icon,
}: {
  label: string
  href: string
  icon: ReactNode
}) => (
  <QuickAction label={label}>
    <Link
      href={href}
      aria-label={label}
      className="dark:hover:bg-repalis-700 focus-visible:ring-ring inline-flex h-8 w-8 items-center justify-center rounded-full text-black transition-colors hover:bg-gray-200 focus-visible:ring-2 focus-visible:outline-none dark:text-white"
    >
      {icon}
    </Link>
  </QuickAction>
)

export const OverviewQuickActions = ({
  organization,
}: {
  organization: schemas['Organization']
}) => {
  const [searchOpen, setSearchOpen] = useState(false)
  const base = `/dashboard/${organization.slug}`

  return (
    <Box alignItems="center" columnGap="s">
      <PayoutQuickLink
        organizationId={organization.id}
        defaultCurrency={organization.default_presentment_currency}
        href={`${base}/finance/payouts`}
      />
      <QuickLink
        label="Metrics"
        href={`${base}/analytics/metrics`}
        icon={<ChartNoAxesColumn className="h-4 w-4" />}
      />
      <QuickAction label="Search">
        <Button
          size="icon"
          variant="secondary"
          className="h-8 w-8"
          aria-label="Search"
          onClick={() => setSearchOpen(true)}
        >
          <Search className="h-4 w-4" />
        </Button>
      </QuickAction>
      <OmniSearch
        open={searchOpen}
        onOpenChange={setSearchOpen}
        organization={organization}
      />
    </Box>
  )
}
