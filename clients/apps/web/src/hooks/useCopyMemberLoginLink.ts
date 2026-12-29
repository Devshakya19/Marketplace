import { toast } from '@/components/Toast/use-toast'
import { useCallback } from 'react'
import { useSafeCopy } from './clipboard'

export const useCopyMemberLoginLink = (_organizationSlug: string) => {
  const safeCopy = useSafeCopy(toast)

  return useCallback(
    async (_memberEmail: string) => {
      const storefrontUrl =
        process.env.NEXT_PUBLIC_STOREFRONT_URL || 'http://localhost:3001'
      const link = `${storefrontUrl}/in/en/account/orders`
      await safeCopy(link)
      toast({
        title: 'Access link copied',
        description:
          'Share it with the member to view their orders on Repalis Marketplace.',
      })
    },
    [safeCopy],
  )
}
