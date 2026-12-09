'use client'

import { useState } from 'react'
import type { GroupMemberBalance, DebtTransfer } from '@/lib/balances'
import { buildUpiPayLink, formatCurrency } from '@/lib/utils'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { ArrowRight, Plus, CheckCircle2, Smartphone } from 'lucide-react'
import { SettlementForm } from './settlement-form'

interface GroupBalancesSectionProps {
  groupId: string
  groupCurrency?: string
  currentUserId: string
  balances: GroupMemberBalance[]
  suggestedTransfers: DebtTransfer[]
  offlineUsers?: { id: string; name: string }[]
  onBalanceUpdate?: () => void
}

function getInitials(name: string | null | undefined): string {
  if (!name) return '?'
  return name
    .split(' ')
    .map((word) => word[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

export function GroupBalancesSection({
  groupId,
  groupCurrency = 'INR',
  currentUserId,
  balances,
  suggestedTransfers,
  offlineUsers = [],
  onBalanceUpdate,
}: GroupBalancesSectionProps) {
  const [settlementFormOpen, setSettlementFormOpen] = useState(false)
  const [selectedTransfer, setSelectedTransfer] = useState<DebtTransfer | null>(null)

  const creditors = balances.filter((b) => b.netBalance > 0.01)
  const debtors = balances.filter((b) => b.netBalance < -0.01)
  const settled = balances.filter((b) => Math.abs(b.netBalance) <= 0.01)
  const userImageById = new Map(balances.map((b) => [b.userId, b.userImage ?? null]))

  const handleRecordSettlement = (transfer: DebtTransfer) => {
    setSelectedTransfer(transfer)
    setSettlementFormOpen(true)
  }

  const handleSettlementSuccess = () => {
    setSelectedTransfer(null)
    onBalanceUpdate?.()
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-border bg-border">
        <div className="bg-card p-4 sm:p-5">
          <p className="text-xs font-medium text-muted-foreground">Owed money</p>
          <p className="num mt-1 font-mono text-xl font-medium text-primary sm:text-2xl">
            {creditors.length}
          </p>
        </div>
        <div className="bg-card p-4 sm:p-5">
          <p className="text-xs font-medium text-muted-foreground">Owes money</p>
          <p className="num mt-1 font-mono text-xl font-medium text-destructive sm:text-2xl">
            {debtors.length}
          </p>
        </div>
        <div className="bg-card p-4 sm:p-5">
          <p className="text-xs font-medium text-muted-foreground">Settled</p>
          <p className="num mt-1 font-mono text-xl font-medium text-foreground sm:text-2xl">
            {settled.length}
          </p>
        </div>
      </div>

      {/* Member Balances */}
      <Card>
        <CardHeader className="border-b border-border/70 pb-4">
          <CardTitle>Member balances</CardTitle>
          <CardDescription>
            Net position from expenses paid, shares owed, and recorded settlements
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0 sm:p-0">
          <div className="divide-y divide-border/70">
            {balances.map((balance) => (
              <div
                key={balance.userId}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar className="h-9 w-9 shrink-0 border border-border">
                    <AvatarImage src={balance.userImage || undefined} />
                    <AvatarFallback className="text-xs font-medium">
                      {getInitials(balance.userName)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-medium text-foreground">
                        {balance.userName}
                      </span>
                      {balance.isOffline && <Badge variant="secondary">Offline</Badge>}
                    </div>
                    <p className="num mt-0.5 font-mono text-xs text-muted-foreground">
                      Paid {formatCurrency(balance.totalPaid, groupCurrency)} · Share{' '}
                      {formatCurrency(balance.totalOwed, groupCurrency)}
                    </p>
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  {balance.netBalance > 0.01 ? (
                    <span className="num font-mono text-sm font-medium text-primary">
                      +{formatCurrency(balance.netBalance, groupCurrency)}
                    </span>
                  ) : balance.netBalance < -0.01 ? (
                    <span className="num font-mono text-sm font-medium text-destructive">
                      {formatCurrency(balance.netBalance, groupCurrency)}
                    </span>
                  ) : (
                    <span className="font-mono text-xs text-muted-foreground">Settled</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Suggested Settlements */}
      {suggestedTransfers.length > 0 ? (
        <Card>
          <CardHeader className="border-b border-border/70 pb-4">
            <CardTitle>Suggested clearing plan</CardTitle>
            <CardDescription>
              {suggestedTransfers.length} direct transfer
              {suggestedTransfers.length === 1 ? '' : 's'} to settle all remaining group balances
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0 sm:p-0">
            <div className="divide-y divide-border/70">
              {suggestedTransfers.map((transfer, index) => (
                <div
                  key={`${transfer.fromUserId}-${transfer.toUserId}-${index}`}
                  className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center sm:px-6"
                >
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="inline-flex items-center gap-2">
                      <Avatar className="h-6 w-6 shrink-0 border border-border">
                        <AvatarImage src={userImageById.get(transfer.fromUserId) || undefined} />
                        <AvatarFallback className="text-[10px] font-medium">
                          {getInitials(transfer.fromUserName)}
                        </AvatarFallback>
                      </Avatar>
                      <span className="font-medium text-foreground">
                        {transfer.fromUserName}
                        {transfer.fromIsOffline ? ' (Offline)' : ''}
                      </span>
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                    <span className="inline-flex items-center gap-2">
                      <Avatar className="h-6 w-6 shrink-0 border border-border">
                        <AvatarImage src={userImageById.get(transfer.toUserId) || undefined} />
                        <AvatarFallback className="text-[10px] font-medium">
                          {getInitials(transfer.toUserName)}
                        </AvatarFallback>
                      </Avatar>
                      <span className="font-medium text-foreground">
                        {transfer.toUserName}
                        {transfer.toIsOffline ? ' (Offline)' : ''}
                      </span>
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
                    <span className="num font-mono text-sm font-medium text-foreground">
                      {formatCurrency(transfer.amount, groupCurrency)}
                    </span>
                    {groupCurrency === 'INR' &&
                      transfer.fromUserId === currentUserId &&
                      !transfer.toIsOffline &&
                      transfer.toUserUpiId &&
                      transfer.amount > 0 && (
                        <Button size="sm" variant="outline" asChild>
                          <a
                            href={buildUpiPayLink({
                              upiId: transfer.toUserUpiId,
                              payeeName: transfer.toUserName,
                              amount: transfer.amount,
                              note: 'SplitMate settlement',
                            })}
                          >
                            <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Pay via UPI</span>
                          </a>
                        </Button>
                      )}
                    <Button size="sm" onClick={() => handleRecordSettlement(transfer)}>
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Record</span>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-5 py-4 text-sm text-muted-foreground">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span>Every participant in this group is settled up.</span>
        </div>
      )}

      <SettlementForm
        open={settlementFormOpen}
        onOpenChange={setSettlementFormOpen}
        groupId={groupId}
        groupCurrency={groupCurrency}
        currentUserId={currentUserId}
        groupMembers={balances
          .filter((b) => !b.isOffline)
          .map((b) => ({
            userId: b.userId,
            userName: b.userName,
            userEmail: b.userEmail,
            userImage: b.userImage,
            userUpiId: b.userUpiId ?? null,
          }))}
        offlineUsers={offlineUsers}
        onSuccess={handleSettlementSuccess}
        defaultFromUserId={selectedTransfer?.fromUserId}
        defaultToUserId={selectedTransfer?.toUserId}
        defaultAmount={selectedTransfer?.amount}
      />
    </div>
  )
}
