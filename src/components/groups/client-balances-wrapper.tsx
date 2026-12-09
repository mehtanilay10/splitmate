'use client'

import { useRouter } from 'next/navigation'
import { GroupBalancesSection } from './group-balances-section'
import type { GroupMemberBalance, DebtTransfer } from '@/lib/balances'

interface ClientBalancesWrapperProps {
  groupId: string
  groupCurrency?: string
  currentUserId: string
  balances: GroupMemberBalance[]
  suggestedTransfers: DebtTransfer[]
  offlineUsers?: { id: string; name: string }[]
}

export function ClientBalancesWrapper({
  groupId,
  groupCurrency = 'INR',
  currentUserId,
  balances,
  suggestedTransfers,
  offlineUsers = [],
}: ClientBalancesWrapperProps) {
  const router = useRouter()

  const handleBalanceUpdate = () => {
    // Force a refresh of the page to update balances
    router.refresh()
  }

  return (
    <GroupBalancesSection
      groupId={groupId}
      groupCurrency={groupCurrency}
      currentUserId={currentUserId}
      balances={balances}
      suggestedTransfers={suggestedTransfers}
      offlineUsers={offlineUsers}
      onBalanceUpdate={handleBalanceUpdate}
    />
  )
}
