'use client'

import { useEffect, useState, useCallback } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Receipt,
  ArrowLeftRight,
  Clock,
  Users,
  Download,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import AddExpenseDialog from '@/components/expenses/add-expense-dialog'
import { ExpenseDetailBlade } from '@/components/expenses/expense-detail-blade'
import { SettlementDetailBlade } from '@/components/settlements/settlement-detail-blade'
import { formatCurrency } from '@/lib/utils'
import { toLocalDateInputValue } from '@/lib/date'
import { SettlementForm } from './settlement-form'

interface BaseTransaction {
  id: string
  amount: number
  currency: string
  date: string
  createdAt: string
}

interface ExpenseTransaction extends BaseTransaction {
  kind: 'expense'
  description: string
  category?: string
  userShare: number
  userInvolved?: boolean
  participantCount: number
  paidBy?: {
    id: string
    name: string | null
    image?: string | null
  } | null
  paidByOfflineUser?: {
    id: string
    name: string
    boundUserId?: string | null
  } | null
}

interface SettlementTransaction extends BaseTransaction {
  kind: 'settlement'
  method: 'CASH' | 'UPI' | 'BANK' | 'OTHER'
  note?: string | null
  fromUser?: {
    id: string
    name: string | null
    image?: string | null
  } | null
  toUser?: {
    id: string
    name: string | null
    image?: string | null
  } | null
  fromOfflineUser?: {
    id: string
    name: string
    boundUserId?: string | null
  } | null
  toOfflineUser?: {
    id: string
    name: string
    boundUserId?: string | null
  } | null
}

type TransactionItem = ExpenseTransaction | SettlementTransaction

interface GroupMember {
  userId: string
  userName: string
  userEmail: string
  userImage?: string | null
  userUpiId?: string | null
}

interface TransactionsTabProps {
  groupId: string
  groupCurrency?: string
  currentUserId: string
  groupMembers: GroupMember[]
  offlineUsers?: Array<{ id: string; name: string; boundUserId?: string | null }>
  onBalanceUpdate?: () => void
}

const PAGE_SIZE = 50

const methodLabels: Record<'CASH' | 'UPI' | 'BANK' | 'OTHER', string> = {
  CASH: 'Cash',
  UPI: 'UPI',
  BANK: 'Bank Transfer',
  OTHER: 'Other',
}

function getInitials(name: string | null | undefined): string {
  if (!name) return '?'
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase()
}

function formatDate(date: string) {
  return new Date(date).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export function TransactionsTab({
  groupId,
  groupCurrency = 'INR',
  currentUserId,
  groupMembers,
  offlineUsers = [],
  onBalanceUpdate,
}: TransactionsTabProps) {
  const [transactions, setTransactions] = useState<TransactionItem[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalCount, setTotalCount] = useState(0)
  const [settlementFormOpen, setSettlementFormOpen] = useState(false)
  const [selectedExpenseId, setSelectedExpenseId] = useState<string | null>(null)
  const [expenseBladeOpen, setExpenseBladeOpen] = useState(false)
  const [selectedSettlementId, setSelectedSettlementId] = useState<string | null>(null)
  const [settlementBladeOpen, setSettlementBladeOpen] = useState(false)

  const fetchTransactions = useCallback(
    async (targetPage: number) => {
      setIsLoading(true)
      setError(null)
      try {
        const response = await fetch(
          `/api/transactions?groupId=${groupId}&page=${targetPage}&limit=${PAGE_SIZE}`
        )
        if (!response.ok) {
          throw new Error('Failed to load transactions')
        }
        const data = await response.json()
        setTransactions(Array.isArray(data.transactions) ? data.transactions : [])
        setTotalPages(data.pagination?.pages ?? 1)
        setTotalCount(data.pagination?.total ?? 0)
        setPage(data.pagination?.page ?? targetPage)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load transactions')
      } finally {
        setIsLoading(false)
      }
    },
    [groupId]
  )

  useEffect(() => {
    fetchTransactions(1)
  }, [fetchTransactions])

  const handleSettlementSuccess = () => {
    fetchTransactions(page)
    onBalanceUpdate?.()
  }

  const handleExpenseChanged = () => {
    fetchTransactions(page)
    onBalanceUpdate?.()
  }

  const getPartyName = (
    user?: { name: string | null } | null,
    offlineUser?: { name: string } | null
  ) => (offlineUser ? offlineUser.name : user?.name || 'Unknown')

  const getDisplayName = (
    user?: { id: string; name: string | null } | null,
    offlineUser?: { boundUserId?: string | null; name: string } | null
  ) =>
    user?.id === currentUserId || offlineUser?.boundUserId === currentUserId
      ? 'You'
      : getPartyName(user, offlineUser)

  const exportToCSV = () => {
    const escapeCell = (val: string) => `"${val.replace(/"/g, '""')}"`
    const headers = [
      'Date',
      'Type',
      'Description',
      'Category / Method',
      'Paid By',
      'To',
      'Amount',
      'Currency',
      'Your Share',
    ]
    const rows = transactions.map((item) => {
      if (item.kind === 'settlement') {
        const fromName = getPartyName(item.fromUser, item.fromOfflineUser)
        const toName = getPartyName(item.toUser, item.toOfflineUser)
        return [
          toLocalDateInputValue(item.date),
          'Settlement',
          escapeCell(
            item.note?.trim() ? `Settlement (${item.note.trim()})` : `${fromName} -> ${toName}`
          ),
          escapeCell(methodLabels[item.method] || item.method),
          escapeCell(fromName),
          escapeCell(toName),
          item.amount.toFixed(2),
          item.currency,
          '0.00',
        ].join(',')
      }

      const payer = getPartyName(item.paidBy, item.paidByOfflineUser)
      return [
        toLocalDateInputValue(item.date),
        'Expense',
        escapeCell(item.description),
        escapeCell(item.category || 'General'),
        escapeCell(payer),
        '',
        item.amount.toFixed(2),
        item.currency,
        item.userShare.toFixed(2),
      ].join(',')
    })
    const csv = [headers.join(','), ...rows].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.setAttribute('href', url)
    link.setAttribute('download', `transactions-${toLocalDateInputValue()}.csv`)
    link.style.visibility = 'hidden'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const openTransactionBlade = (item: TransactionItem) => {
    if (item.kind === 'settlement') {
      setSelectedSettlementId(item.id)
      setSettlementBladeOpen(true)
    } else {
      setSelectedExpenseId(item.id)
      setExpenseBladeOpen(true)
    }
  }

  const renderParty = (
    user?: { id: string; name: string | null; image?: string | null } | null,
    offlineUser?: { id: string; name: string; boundUserId?: string | null } | null,
    suffix?: string
  ) => {
    const name = getPartyName(user, offlineUser)
    const isCurrent = user?.id === currentUserId || offlineUser?.boundUserId === currentUserId
    return (
      <div className="flex items-center gap-2">
        <Avatar className="h-6 w-6 shrink-0 border border-border/60">
          <AvatarImage src={user?.image || undefined} />
          <AvatarFallback className="text-[10px] font-medium">{getInitials(name)}</AvatarFallback>
        </Avatar>
        <span className="truncate text-sm">
          {name}
          {isCurrent ? ' (You)' : ''}
          {suffix ? ` ${suffix}` : ''}
        </span>
      </div>
    )
  }

  const addExpenseDialog = (
    <AddExpenseDialog
      groups={[
        {
          id: groupId,
          currency: groupCurrency,
          members: groupMembers.map((m) => ({
            userId: m.userId,
            user: { name: m.userName, email: m.userEmail, image: m.userImage },
          })),
          offlineUsers,
        },
      ]}
      currentUserId={currentUserId}
    />
  )

  return (
    <>
      <Card>
        <CardHeader className="p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <CardTitle>Expenses &amp; settlements</CardTitle>
              <CardDescription>
                Chronological record of expenses and clearing transfers
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {addExpenseDialog}
              <Button
                onClick={() => setSettlementFormOpen(true)}
                variant="outline"
                size="sm"
                className="min-h-10 w-full sm:w-auto"
              >
                <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
                <span>Record settlement</span>
              </Button>
              {transactions.length > 0 && (
                <Button
                  onClick={exportToCSV}
                  variant="outline"
                  size="sm"
                  className="min-h-10 w-full sm:w-auto"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Export CSV</span>
                </Button>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-4 sm:p-6">
          {isLoading ? (
            <div className="space-y-3">
              <div className="space-y-3 md:hidden">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-3.5 rounded-xl border border-border/80 bg-surface/50 p-4"
                  >
                    <Skeleton className="mt-0.5 h-9 w-9 shrink-0 rounded-full" />
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex items-start justify-between gap-4">
                        <Skeleton className="h-4 w-44" />
                        <Skeleton className="h-4 w-20" />
                      </div>
                      <div className="flex items-center gap-2">
                        <Skeleton className="h-5 w-16 rounded-md" />
                        <Skeleton className="h-3.5 w-28" />
                      </div>
                      <Skeleton className="h-3 w-40" />
                    </div>
                  </div>
                ))}
              </div>
              <div className="hidden divide-y divide-border/70 rounded-lg border border-border/70 md:block">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="grid grid-cols-6 items-center gap-4 px-4 py-3.5">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-4 w-20" />
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="ml-auto h-4 w-16" />
                    <Skeleton className="ml-auto h-4 w-16" />
                  </div>
                ))}
              </div>
            </div>
          ) : error ? (
            <div className="space-y-2 py-8 text-center text-destructive">
              <Receipt className="mx-auto h-10 w-10" />
              <p className="text-sm font-medium">{error}</p>
              <Button variant="outline" size="sm" onClick={() => fetchTransactions(page)}>
                Retry
              </Button>
            </div>
          ) : transactions.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border/80 px-6 py-12 text-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-surface text-muted-foreground">
                <Receipt className="h-4 w-4" aria-hidden="true" />
              </div>
              <p className="mt-3 text-base font-medium text-foreground">
                No expenses in this group
              </p>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                Add the first shared expense or log a settlement to calculate balances.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                {addExpenseDialog}
                <Button variant="outline" onClick={() => setSettlementFormOpen(true)}>
                  Record settlement
                </Button>
              </div>
            </div>
          ) : (
            <>
              {/* Mobile card view */}
              <div className="space-y-3 md:hidden">
                {transactions.map((item) => {
                  const isSettlement = item.kind === 'settlement'

                  let partyUser:
                    { id: string; name: string | null; image?: string | null } | null | undefined
                  let partyOffline:
                    { id: string; name: string; boundUserId?: string | null } | null | undefined
                  let title: string
                  let subtitle: string
                  let badgeText: string
                  let method: string | undefined

                  if (isSettlement) {
                    const s = item as SettlementTransaction
                    partyUser = s.fromUser
                    partyOffline = s.fromOfflineUser
                    const fromName = getDisplayName(s.fromUser, s.fromOfflineUser)
                    const toName = getDisplayName(s.toUser, s.toOfflineUser)
                    title = s.note?.trim() ? s.note.trim() : `${fromName} → ${toName}`
                    subtitle = `From ${fromName} to ${toName}`
                    badgeText = 'Settlement'
                    method = methodLabels[s.method] || s.method
                  } else {
                    const e = item as ExpenseTransaction
                    partyUser = e.paidBy
                    partyOffline = e.paidByOfflineUser
                    title = e.description
                    subtitle = `Paid by ${getDisplayName(e.paidBy, e.paidByOfflineUser)}`
                    badgeText = 'Expense'
                    method = undefined
                  }

                  const partyName = getPartyName(partyUser, partyOffline)
                  const isFromMe =
                    partyUser?.id === currentUserId || partyOffline?.boundUserId === currentUserId

                  return (
                    <div
                      key={`${item.kind}:${item.id}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => openTransactionBlade(item)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          openTransactionBlade(item)
                        }
                      }}
                      className="flex cursor-pointer items-start gap-3.5 rounded-xl border border-border/80 bg-surface/50 p-4 transition-colors hover:border-border hover:bg-surface-raised/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Avatar className="mt-0.5 h-9 w-9 shrink-0 border border-border">
                        <AvatarImage src={partyUser?.image || undefined} />
                        <AvatarFallback className="text-xs font-medium">
                          {getInitials(partyName)}
                        </AvatarFallback>
                      </Avatar>

                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex min-w-0 items-center gap-2">
                            {isSettlement ? (
                              <ArrowLeftRight
                                className="h-4 w-4 shrink-0 text-primary"
                                aria-hidden="true"
                              />
                            ) : (
                              <Receipt
                                className="h-4 w-4 shrink-0 text-muted-foreground"
                                aria-hidden="true"
                              />
                            )}
                            <p className="truncate text-sm font-medium text-foreground">{title}</p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="num font-mono text-sm font-medium text-foreground">
                              {formatCurrency(item.amount, item.currency)}
                            </p>
                            {!isSettlement &&
                              (item as ExpenseTransaction).userInvolved !== false &&
                              (item as ExpenseTransaction).userShare > 0 && (
                                <p className="num mt-0.5 font-mono text-xs text-destructive">
                                  Share{' '}
                                  {formatCurrency(
                                    (item as ExpenseTransaction).userShare,
                                    item.currency
                                  )}
                                </p>
                              )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={isSettlement ? 'default' : 'outline'}>{badgeText}</Badge>
                          {method && <Badge variant="secondary">{method}</Badge>}
                          <span className="text-xs text-muted-foreground">{subtitle}</span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          <span className="num inline-flex items-center gap-1.5 font-mono">
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            {formatDate(item.date)}
                          </span>
                          {!isSettlement &&
                            (item as ExpenseTransaction).participantCount !== undefined && (
                              <span className="num inline-flex items-center gap-1.5 font-mono">
                                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                                {(item as ExpenseTransaction).participantCount}{' '}
                                {(item as ExpenseTransaction).participantCount === 1
                                  ? 'person'
                                  : 'people'}
                              </span>
                            )}
                          {isSettlement && isFromMe && (
                            <span className="text-xs font-medium text-primary">You sent this</span>
                          )}
                        </div>

                        {!isSettlement && (item as ExpenseTransaction).category && (
                          <p className="text-xs text-muted-foreground">
                            {(item as ExpenseTransaction).category}
                          </p>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Desktop table view */}
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Details</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Paid by / From</TableHead>
                      <TableHead>Participants / Method</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead className="text-right">Your share</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {transactions.map((item) => {
                      if (item.kind === 'settlement') {
                        const fromName = getPartyName(item.fromUser, item.fromOfflineUser)
                        const toName = getPartyName(item.toUser, item.toOfflineUser)
                        const isFromMe =
                          item.fromUser?.id === currentUserId ||
                          item.fromOfflineUser?.boundUserId === currentUserId
                        const isToMe =
                          item.toUser?.id === currentUserId ||
                          item.toOfflineUser?.boundUserId === currentUserId

                        return (
                          <TableRow
                            key={`settlement:${item.id}`}
                            className="cursor-pointer"
                            onClick={() => openTransactionBlade(item)}
                          >
                            <TableCell className="font-medium">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  openTransactionBlade(item)
                                }}
                                className="rounded text-left font-medium transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              >
                                {fromName} → {toName}
                              </button>
                              <div className="mt-0.5 flex items-center gap-1.5 text-xs font-normal text-muted-foreground">
                                <Badge variant="secondary" className="text-[10px]">
                                  Settlement · {methodLabels[item.method] || item.method}
                                </Badge>
                                {item.note && <span className="truncate">{item.note}</span>}
                              </div>
                            </TableCell>
                            <TableCell>
                              <div className="num font-mono text-xs text-foreground">
                                {formatDate(item.date)}
                              </div>
                            </TableCell>
                            <TableCell>
                              {renderParty(item.fromUser, item.fromOfflineUser)}
                            </TableCell>
                            <TableCell>
                              <span className="text-sm text-muted-foreground">
                                → {toName}
                                {isToMe ? ' (You)' : ''}
                              </span>
                            </TableCell>
                            <TableCell className="num text-right font-mono font-medium text-primary">
                              {formatCurrency(item.amount, item.currency)}
                            </TableCell>
                            <TableCell className="text-right text-xs text-muted-foreground">
                              {isFromMe ? 'You paid' : isToMe ? 'You received' : '—'}
                            </TableCell>
                          </TableRow>
                        )
                      }

                      return (
                        <TableRow
                          key={`expense:${item.id}`}
                          className="cursor-pointer"
                          onClick={() => openTransactionBlade(item)}
                        >
                          <TableCell className="font-medium">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                openTransactionBlade(item)
                              }}
                              className="rounded text-left font-medium transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              {item.description}
                            </button>
                            <div className="text-xs font-normal text-muted-foreground">
                              {item.category || 'General'}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="num font-mono text-xs text-foreground">
                              {formatDate(item.date)}
                            </div>
                          </TableCell>
                          <TableCell>{renderParty(item.paidBy, item.paidByOfflineUser)}</TableCell>
                          <TableCell>
                            <span className="num inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                              <Users className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                              {item.participantCount} participant
                              {item.participantCount !== 1 ? 's' : ''}
                            </span>
                          </TableCell>
                          <TableCell className="num text-right font-mono font-medium text-foreground">
                            {formatCurrency(item.amount, item.currency)}
                          </TableCell>
                          <TableCell className="num text-right font-mono text-xs">
                            {item.userInvolved === false ? (
                              <span className="text-muted-foreground">—</span>
                            ) : (
                              <span
                                className={
                                  item.userShare > 0.005
                                    ? 'text-destructive'
                                    : 'text-muted-foreground'
                                }
                              >
                                {formatCurrency(item.userShare, item.currency)}
                              </span>
                            )}
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>

              {/* Pagination */}
              {totalCount > 0 && (
                <div className="flex flex-col items-center justify-between gap-3 border-t border-border/70 pt-4 sm:flex-row">
                  <p className="text-xs text-muted-foreground">
                    Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, totalCount)} of{' '}
                    {totalCount} transactions
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page <= 1 || isLoading}
                      onClick={() => fetchTransactions(page - 1)}
                    >
                      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                      <span>Previous</span>
                    </Button>
                    <span className="num px-2 font-mono text-xs text-muted-foreground">
                      Page {page} of {totalPages}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page >= totalPages || isLoading}
                      onClick={() => fetchTransactions(page + 1)}
                    >
                      <span>Next</span>
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <SettlementForm
        open={settlementFormOpen}
        onOpenChange={setSettlementFormOpen}
        groupId={groupId}
        groupCurrency={groupCurrency}
        currentUserId={currentUserId}
        groupMembers={groupMembers}
        offlineUsers={offlineUsers}
        onSuccess={handleSettlementSuccess}
      />

      <ExpenseDetailBlade
        expenseId={selectedExpenseId}
        open={expenseBladeOpen}
        onOpenChange={setExpenseBladeOpen}
        onExpenseUpdated={handleExpenseChanged}
        onExpenseDeleted={handleExpenseChanged}
      />

      <SettlementDetailBlade
        settlementId={selectedSettlementId}
        open={settlementBladeOpen}
        onOpenChange={setSettlementBladeOpen}
        onSettlementUpdated={handleSettlementSuccess}
        onSettlementDeleted={handleSettlementSuccess}
      />
    </>
  )
}
