'use client'

import { useRouter } from 'next/navigation'
import { TransactionsTab } from './transactions-tab'

interface ClientTransactionsWrapperProps {
  groupId: string
  groupCurrency?: string
  currentUserId: string
  groupMembers: Array<{
    userId: string
    userName: string
    userEmail: string
    userImage?: string | null
    userUpiId?: string | null
  }>
  offlineUsers?: Array<{
    id: string
    name: string
    boundUserId?: string | null
  }>
}

export function ClientTransactionsWrapper({
  groupId,
  groupCurrency = 'INR',
  currentUserId,
  groupMembers,
  offlineUsers = [],
}: ClientTransactionsWrapperProps) {
  const router = useRouter()

  const handleBalanceUpdate = () => {
    // Force a refresh of the page to update balances
    router.refresh()
  }

  return (
    <TransactionsTab
      groupId={groupId}
      groupCurrency={groupCurrency}
      currentUserId={currentUserId}
      groupMembers={groupMembers}
      offlineUsers={offlineUsers}
      onBalanceUpdate={handleBalanceUpdate}
    />
  )
}
