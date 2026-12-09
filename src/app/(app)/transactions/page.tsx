'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { useSession } from 'next-auth/react'
import { redirect } from 'next/navigation'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Receipt,
  ArrowLeftRight,
  Filter,
  Users,
  AlertCircle,
  Search,
  Loader2,
  Download,
} from 'lucide-react'
import Link from 'next/link'
import { formatCurrency } from '@/lib/utils'
import { EXPENSE_CATEGORIES } from '@/lib/split'
import {
  getUserTimeZone,
  localEndOfDayIso,
  localStartOfDayIso,
  toLocalDateInputValue,
} from '@/lib/date'
import { DEFAULT_GROUP_ICON } from '@/lib/group-icons'
import { GroupIcon } from '@/components/group-icon'
import { ExpenseDetailBlade } from '@/components/expenses/expense-detail-blade'
import { SettlementDetailBlade } from '@/components/settlements/settlement-detail-blade'
import TransactionsLoading from './loading'

interface BaseTransaction {
  id: string
  amount: number
  currency: string
  date: string
  createdAt: string
  group: {
    id: string
    name: string
    iconEmoji?: string | null
    iconColor?: string | null
  }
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

interface Group {
  id: string
  name: string
  iconEmoji?: string | null
  iconColor?: string | null
}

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

export default function TransactionsPage() {
  const { data: session, status } = useSession()
  const [transactions, setTransactions] = useState<TransactionItem[]>([])
  const [groups, setGroups] = useState<Group[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalCount, setTotalCount] = useState(0)
  const [selectedExpenseId, setSelectedExpenseId] = useState<string | null>(null)
  const [expenseDetailOpen, setExpenseDetailOpen] = useState(false)
  const [selectedSettlementId, setSelectedSettlementId] = useState<string | null>(null)
  const [settlementDetailOpen, setSettlementDetailOpen] = useState(false)
  const [filters, setFilters] = useState({
    type: 'all',
    groupId: 'all',
    category: 'all',
    involved: 'all',
    q: '',
    dateFrom: '',
    dateTo: '',
  })
  const [debouncedQ, setDebouncedQ] = useState('')
  const abortControllerRef = useRef<AbortController | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQ(filters.q)
    }, 250)
    return () => clearTimeout(timer)
  }, [filters.q])

  const buildQueryParams = useCallback(
    (targetPage?: number) => {
      const params = new URLSearchParams()
      if (filters.type && filters.type !== 'all') {
        params.append('type', filters.type)
      }
      if (filters.groupId && filters.groupId !== 'all') {
        params.append('groupId', filters.groupId)
      }
      if (filters.category && filters.category !== 'all') {
        params.append('category', filters.category)
      }
      if (filters.involved && filters.involved !== 'all') {
        params.append('involved', filters.involved)
      }
      if (debouncedQ.trim()) params.append('q', debouncedQ.trim())
      if (filters.dateFrom) params.append('dateFrom', localStartOfDayIso(filters.dateFrom))
      if (filters.dateTo) params.append('dateTo', localEndOfDayIso(filters.dateTo))
      params.append('tz', getUserTimeZone())
      if (targetPage) params.append('page', String(targetPage))
      return params
    },
    [
      filters.type,
      filters.groupId,
      filters.category,
      filters.involved,
      filters.dateFrom,
      filters.dateTo,
      debouncedQ,
    ]
  )

  const fetchTransactions = useCallback(async () => {
    abortControllerRef.current?.abort()
    const controller = new AbortController()
    abortControllerRef.current = controller

    setLoading(true)
    setError(null)
    setPage(1)
    try {
      const params = buildQueryParams()
      const response = await fetch(`/api/transactions?${params.toString()}`, {
        signal: controller.signal,
      })
      if (!response.ok) {
        throw new Error('Failed to load transactions')
      }
      const data = await response.json()
      setTransactions(Array.isArray(data.transactions) ? data.transactions : [])
      setTotalPages(data.pagination?.pages ?? 1)
      setTotalCount(data.pagination?.total ?? 0)
      setPage(data.pagination?.page ?? 1)
    } catch (err) {
      if ((err as Error).name === 'AbortError') return
      setError(err instanceof Error ? err.message : 'Failed to load transactions')
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false)
      }
    }
  }, [buildQueryParams])

  useEffect(() => {
    if (status !== 'authenticated') return
    fetchTransactions()
    return () => abortControllerRef.current?.abort()
  }, [fetchTransactions, status])

  const openTransactionBlade = (item: TransactionItem) => {
    if (item.kind === 'settlement') {
      setSelectedSettlementId(item.id)
      setSettlementDetailOpen(true)
    } else {
      setSelectedExpenseId(item.id)
      setExpenseDetailOpen(true)
    }
  }

  const loadMore = async () => {
    if (loadingMore || page >= totalPages) return
    setLoadingMore(true)
    try {
      const nextPage = page + 1
      const params = buildQueryParams(nextPage)
      const response = await fetch(`/api/transactions?${params.toString()}`)
      if (!response.ok) throw new Error('Failed to load more transactions')
      const data = await response.json()
      setTransactions((prev) => {
        const existingKeys = new Set(prev.map((t) => `${t.kind}:${t.id}`))
        const incoming = Array.isArray(data.transactions)
          ? (data.transactions as TransactionItem[])
          : []
        return [...prev, ...incoming.filter((t) => !existingKeys.has(`${t.kind}:${t.id}`))]
      })
      setPage(data.pagination?.page ?? nextPage)
      setTotalPages(data.pagination?.pages ?? totalPages)
      if (typeof data.pagination?.total === 'number') {
        setTotalCount(data.pagination.total)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load more transactions')
    } finally {
      setLoadingMore(false)
    }
  }

  useEffect(() => {
    if (status !== 'authenticated') return

    const fetchGroups = async () => {
      try {
        const response = await fetch('/api/groups')
        if (response.ok) {
          const data = await response.json()
          setGroups(Array.isArray(data) ? data : Array.isArray(data.groups) ? data.groups : [])
        }
      } catch (err) {
        console.error('Error fetching groups:', err)
      }
    }

    fetchGroups()
  }, [status])

  if (status === 'loading') {
    return <TransactionsLoading />
  }

  if (status === 'unauthenticated') {
    redirect('/public/auth/signin')
  }

  const handleFilterChange = (key: string, value: string) => {
    setFilters((prev) => ({
      ...prev,
      [key]: value,
      ...(key === 'type' && value === 'settlement' ? { category: 'all' } : {}),
    }))
  }

  const clearFilters = () => {
    setFilters({
      type: 'all',
      groupId: 'all',
      category: 'all',
      involved: 'all',
      q: '',
      dateFrom: '',
      dateTo: '',
    })
  }

  const getPartyName = (
    user?: { name: string | null } | null,
    offlineUser?: { name: string } | null
  ) => (offlineUser ? offlineUser.name : user?.name || 'Unknown')

  const exportToCSV = () => {
    const escapeCell = (val: string) => `"${val.replace(/"/g, '""')}"`
    const headers = [
      'Date',
      'Type',
      'Description',
      'Category / Method',
      'Group',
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
          escapeCell(item.group.name),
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
        escapeCell(item.group.name),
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
          Transactions
        </h1>
        <Button
          variant="outline"
          size="sm"
          onClick={exportToCSV}
          disabled={transactions.length === 0}
          className="w-full sm:w-auto"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>Export CSV</span>
        </Button>
      </div>

      {/* Filters */}
      <search>
        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="flex items-center gap-2 text-base">
              <Filter className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span>Filter transactions</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-2">
                <label htmlFor="filter-type" className="text-xs font-medium text-muted-foreground">
                  Transaction type
                </label>
                <Select
                  value={filters.type}
                  onValueChange={(value) => handleFilterChange('type', value)}
                >
                  <SelectTrigger id="filter-type">
                    <SelectValue placeholder="All types" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All transactions</SelectItem>
                    <SelectItem value="expense">Expenses only</SelectItem>
                    <SelectItem value="settlement">Settlements only</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <label htmlFor="filter-group" className="text-xs font-medium text-muted-foreground">
                  Group
                </label>
                <Select
                  value={filters.groupId}
                  onValueChange={(value) => handleFilterChange('groupId', value)}
                >
                  <SelectTrigger id="filter-group">
                    <SelectValue placeholder="All groups" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All groups</SelectItem>
                    {groups.map((group) => (
                      <SelectItem key={group.id} value={group.id}>
                        <span className="flex items-center gap-2">
                          <span
                            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-border/60"
                            style={{ backgroundColor: group.iconColor || undefined }}
                          >
                            <GroupIcon
                              name={group.iconEmoji || DEFAULT_GROUP_ICON}
                              className="h-3 w-3"
                            />
                          </span>
                          {group.name}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <label
                  htmlFor="filter-category"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Category
                </label>
                <Select
                  value={filters.category}
                  onValueChange={(value) => handleFilterChange('category', value)}
                  disabled={filters.type === 'settlement'}
                >
                  <SelectTrigger id="filter-category">
                    <SelectValue placeholder="All categories" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All categories</SelectItem>
                    {EXPENSE_CATEGORIES.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {cat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <label
                  htmlFor="filter-involved"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Role
                </label>
                <Select
                  value={filters.involved}
                  onValueChange={(value) => handleFilterChange('involved', value)}
                >
                  <SelectTrigger id="filter-involved">
                    <SelectValue placeholder="All entries" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All entries</SelectItem>
                    <SelectItem value="paid_by_me">Paid by me</SelectItem>
                    <SelectItem value="involves_me">Involves me</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <label htmlFor="filter-q" className="text-xs font-medium text-muted-foreground">
                  Search
                </label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    id="filter-q"
                    type="search"
                    placeholder="Description, note, or category"
                    value={filters.q}
                    onChange={(e) => handleFilterChange('q', e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <label htmlFor="filter-from" className="text-xs font-medium text-muted-foreground">
                  From date
                </label>
                <Input
                  id="filter-from"
                  type="date"
                  value={filters.dateFrom}
                  onChange={(e) => handleFilterChange('dateFrom', e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="filter-to" className="text-xs font-medium text-muted-foreground">
                  To date
                </label>
                <Input
                  id="filter-to"
                  type="date"
                  value={filters.dateTo}
                  onChange={(e) => handleFilterChange('dateTo', e.target.value)}
                />
              </div>
              <div className="flex items-end">
                <Button variant="outline" onClick={clearFilters} className="w-full">
                  Reset filters
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </search>

      {/* Transactions List */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Receipt
              className="h-4 w-4 text-muted-foreground"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <span>Transactions</span>
          </CardTitle>
          <CardDescription>
            {totalCount} transaction{totalCount !== 1 ? 's' : ''} found
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-4">
              <div className="space-y-3 md:hidden">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="space-y-3 rounded-lg border border-border/70 p-4">
                    <div className="flex items-start justify-between">
                      <div className="space-y-1.5">
                        <Skeleton className="h-4 w-36" />
                        <Skeleton className="h-4 w-24" />
                      </div>
                      <div className="space-y-1.5 text-right">
                        <Skeleton className="ml-auto h-4 w-20" />
                        <Skeleton className="ml-auto h-3 w-16" />
                      </div>
                    </div>
                    <div className="flex justify-between border-t border-border/60 pt-2">
                      <Skeleton className="h-3 w-28" />
                      <Skeleton className="h-3 w-20" />
                    </div>
                  </div>
                ))}
              </div>
              <div className="hidden divide-y divide-border/70 rounded-lg border border-border/70 md:block">
                {Array.from({ length: 5 }).map((_, i) => (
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
              <AlertCircle className="mx-auto h-10 w-10" />
              <p className="text-sm font-medium">{error}</p>
            </div>
          ) : transactions.length === 0 ? (
            <div className="py-8 text-center text-muted-foreground">
              <Receipt className="mx-auto mb-4 h-12 w-12 opacity-50" />
              <p className="mb-2 text-lg font-medium">No transactions found</p>
              <p className="mb-4">
                Try adjusting your filters or record an expense or settlement in a group
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Card View */}
              <div className="space-y-3 md:hidden">
                {transactions.map((item) => {
                  const isSettlement = item.kind === 'settlement'
                  const currentUserId = session?.user?.id

                  if (isSettlement) {
                    const fromName = getPartyName(item.fromUser, item.fromOfflineUser)
                    const toName = getPartyName(item.toUser, item.toOfflineUser)
                    const isFromMe =
                      item.fromUser?.id === currentUserId ||
                      item.fromOfflineUser?.boundUserId === currentUserId
                    const isToMe =
                      item.toUser?.id === currentUserId ||
                      item.toOfflineUser?.boundUserId === currentUserId

                    return (
                      <div
                        key={`settlement:${item.id}`}
                        className="space-y-2 rounded-lg border p-4 transition-colors hover:bg-muted/50"
                      >
                        <button
                          type="button"
                          onClick={() => openTransactionBlade(item)}
                          className="flex w-full items-start justify-between gap-2 rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="truncate font-medium">
                                {fromName} → {toName}
                              </span>
                            </div>
                            <div className="mt-1 flex items-center gap-2">
                              <Badge variant="secondary" className="text-[10px]">
                                Settlement · {methodLabels[item.method] || item.method}
                              </Badge>
                              {item.note && (
                                <span className="truncate text-xs text-muted-foreground">
                                  {item.note}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="num font-mono text-sm font-medium text-foreground">
                              {formatCurrency(item.amount, item.currency)}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {isFromMe ? 'You paid' : isToMe ? 'You received' : 'Transfer'}
                            </p>
                          </div>
                        </button>
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2 text-xs text-muted-foreground">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={`/groups/${item.group.id}`}
                              className="inline-flex items-center gap-1.5 text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              <span
                                className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-border/60"
                                style={{ backgroundColor: item.group.iconColor || undefined }}
                              >
                                <GroupIcon
                                  name={item.group.iconEmoji || DEFAULT_GROUP_ICON}
                                  className="h-2.5 w-2.5"
                                />
                              </span>
                              <span>{item.group.name}</span>
                            </Link>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1">
                              <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
                              <span>{fromName} settled</span>
                            </span>
                          </div>
                          <span className="num font-mono">
                            {new Date(item.date).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </span>
                        </div>
                      </div>
                    )
                  }

                  const payerName = getPartyName(item.paidBy, item.paidByOfflineUser)
                  const isMe =
                    item.paidBy?.id === currentUserId ||
                    item.paidByOfflineUser?.boundUserId === currentUserId

                  return (
                    <div
                      key={`expense:${item.id}`}
                      className="space-y-2 rounded-lg border p-4 transition-colors hover:bg-muted/50"
                    >
                      <button
                        type="button"
                        onClick={() => openTransactionBlade(item)}
                        className="flex w-full items-start justify-between gap-2 rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium">{item.description}</p>
                          {item.category && (
                            <p className="mt-0.5 text-xs text-muted-foreground">{item.category}</p>
                          )}
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="num font-mono text-sm font-medium text-foreground">
                            {formatCurrency(item.amount, item.currency)}
                          </p>
                          <p className="num font-mono text-xs text-muted-foreground">
                            Share{' '}
                            {item.userInvolved === false
                              ? '—'
                              : formatCurrency(item.userShare, item.currency)}
                          </p>
                        </div>
                      </button>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2 text-xs text-muted-foreground">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/groups/${item.group.id}`}
                            className="inline-flex items-center gap-1.5 text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <span
                              className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-border/60"
                              style={{ backgroundColor: item.group.iconColor || undefined }}
                            >
                              <GroupIcon
                                name={item.group.iconEmoji || DEFAULT_GROUP_ICON}
                                className="h-2.5 w-2.5"
                              />
                            </span>
                            <span>{item.group.name}</span>
                          </Link>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1.5">
                            <Avatar className="h-4 w-4 border border-border/60">
                              <AvatarImage src={item.paidBy?.image || undefined} />
                              <AvatarFallback className="text-[9px] font-medium">
                                {getInitials(payerName)}
                              </AvatarFallback>
                            </Avatar>
                            <span>
                              Paid by {payerName}
                              {isMe && ' (You)'}
                            </span>
                          </span>
                        </div>
                        <span className="num font-mono">
                          {new Date(item.date).toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Desktop Table View */}
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Description</TableHead>
                      <TableHead>Group</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Paid by</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead className="text-right">Your share</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {transactions.map((item) => {
                      const currentUserId = session?.user?.id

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
                                className="flex items-center gap-2 rounded text-left font-medium transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              >
                                <ArrowLeftRight
                                  className="h-3.5 w-3.5 shrink-0 text-primary"
                                  aria-hidden="true"
                                />
                                <span>
                                  {fromName} → {toName}
                                </span>
                              </button>
                              <div className="mt-0.5 flex items-center gap-1.5 text-xs font-normal text-muted-foreground">
                                <Badge variant="secondary" className="text-[10px]">
                                  Settlement · {methodLabels[item.method] || item.method}
                                </Badge>
                                {item.note && <span className="truncate">{item.note}</span>}
                              </div>
                            </TableCell>
                            <TableCell>
                              <Link
                                href={`/groups/${item.group.id}`}
                                className="inline-flex items-center gap-2 text-sm text-primary hover:underline"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <span
                                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-border/60"
                                  style={{ backgroundColor: item.group.iconColor || undefined }}
                                >
                                  <GroupIcon
                                    name={item.group.iconEmoji || DEFAULT_GROUP_ICON}
                                    className="h-3 w-3"
                                  />
                                </span>
                                <span>{item.group.name}</span>
                              </Link>
                            </TableCell>
                            <TableCell>
                              <div className="num font-mono text-xs text-foreground">
                                {new Date(item.date).toLocaleDateString('en-IN', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric',
                                })}
                              </div>
                              <div className="mt-1 text-xs text-muted-foreground">
                                {methodLabels[item.method] || item.method}
                              </div>
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-2">
                                <Avatar className="h-6 w-6">
                                  <AvatarImage src={item.fromUser?.image || undefined} />
                                  <AvatarFallback className="text-xs">
                                    {getInitials(fromName)}
                                  </AvatarFallback>
                                </Avatar>
                                <span className="text-sm">
                                  {fromName}
                                  {isFromMe && ' (You)'}
                                </span>
                              </div>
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

                      const payerName = getPartyName(item.paidBy, item.paidByOfflineUser)
                      const isMe =
                        item.paidBy?.id === currentUserId ||
                        item.paidByOfflineUser?.boundUserId === currentUserId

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
                            {item.category && (
                              <div className="text-xs font-normal text-muted-foreground">
                                {item.category}
                              </div>
                            )}
                          </TableCell>
                          <TableCell>
                            <Link
                              href={`/groups/${item.group.id}`}
                              className="inline-flex items-center gap-2 text-sm text-primary hover:underline"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <span
                                className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-border/60"
                                style={{ backgroundColor: item.group.iconColor || undefined }}
                              >
                                <GroupIcon
                                  name={item.group.iconEmoji || DEFAULT_GROUP_ICON}
                                  className="h-3 w-3"
                                />
                              </span>
                              <span>{item.group.name}</span>
                            </Link>
                          </TableCell>
                          <TableCell>
                            <div className="num font-mono text-xs text-foreground">
                              {new Date(item.date).toLocaleDateString('en-IN', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                              })}
                            </div>
                            <div className="num mt-1 flex items-center gap-1 font-mono text-xs text-muted-foreground">
                              <Users className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                              <span>
                                {item.participantCount} participant
                                {item.participantCount !== 1 ? 's' : ''}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <Avatar className="h-6 w-6">
                                <AvatarImage src={item.paidBy?.image || undefined} />
                                <AvatarFallback className="text-xs">
                                  {getInitials(payerName)}
                                </AvatarFallback>
                              </Avatar>
                              <span className="text-sm">
                                {payerName}
                                {isMe && ' (You)'}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="num text-right font-mono font-medium">
                            {formatCurrency(item.amount, item.currency)}
                          </TableCell>
                          <TableCell className="num text-right font-mono text-muted-foreground">
                            {item.userInvolved === false
                              ? '—'
                              : formatCurrency(item.userShare, item.currency)}
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            </>
          )}

          {!loading && !error && transactions.length > 0 && page < totalPages && (
            <div className="flex justify-center border-t border-border/70 pt-4">
              <Button variant="outline" onClick={loadMore} disabled={loadingMore}>
                {loadingMore && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                )}
                {loadingMore
                  ? 'Loading...'
                  : `Load more (${transactions.length} of ${totalCount || transactions.length} shown)`}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <ExpenseDetailBlade
        expenseId={selectedExpenseId}
        open={expenseDetailOpen}
        onOpenChange={setExpenseDetailOpen}
        onExpenseUpdated={fetchTransactions}
        onExpenseDeleted={fetchTransactions}
      />

      <SettlementDetailBlade
        settlementId={selectedSettlementId}
        open={settlementDetailOpen}
        onOpenChange={setSettlementDetailOpen}
        onSettlementUpdated={fetchTransactions}
        onSettlementDeleted={fetchTransactions}
      />
    </div>
  )
}
