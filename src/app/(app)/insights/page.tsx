'use client'

import { useState, useEffect } from 'react'
import dynamic from 'next/dynamic'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { CalendarIcon, Layers, TagIcon, Waypoints } from 'lucide-react'
import Link from 'next/link'
import { formatCurrency } from '@/lib/utils'
import { DEFAULT_GROUP_CURRENCY, DEFAULT_GROUP_ICON } from '@/lib/group-icons'
import {
  getUserTimeZone,
  localEndOfDayIso,
  localStartOfDayIso,
  toLocalDateInputValue,
} from '@/lib/date'
import { GroupIcon } from '@/components/group-icon'
import { Skeleton } from '@/components/ui/skeleton'
import type { FlowLink } from '@/components/insights/flow-sankey'
import InsightsLoading from './loading'

const FlowSankey = dynamic(
  () => import('@/components/insights/flow-sankey').then((mod) => mod.FlowSankey),
  {
    ssr: false,
    loading: () => <Skeleton className="h-64 w-full rounded-lg" />,
  }
)

interface Group {
  id: string
  name: string
  iconEmoji?: string | null
  iconColor?: string | null
}

interface MonthlySummary {
  month: string
  totalAmount: number
}

interface GroupSummary {
  id: string
  name: string
  iconEmoji?: string | null
  iconColor?: string | null
  currency?: string | null
  totalAmount: number
  userPaid: number
  userOwed: number
}

interface CategorySummary {
  category: string
  totalAmount: number
  count: number
}

interface UserSummary {
  id: string
  name: string
  image?: string | null
  isOffline: boolean
  totalPaid: number
  totalOwed: number
  netBalance: number
}

interface CurrencyTotals {
  currency: string
  totalPaid: number
  totalOwed: number
  settlementsPaid: number
  settlementsReceived: number
  settlementImpact: number
  netBalance: number
}

interface InsightsSummary {
  primaryCurrency: string
  availableCurrencies?: string[]
  totalsByCurrency: CurrencyTotals[]
  totalSpent: number
  totalPaid: number
  totalOwed: number
  settlementsPaid: number
  settlementsReceived: number
  settlementImpact: number
  netBalance: number
  topGroups: GroupSummary[]
  monthlyExpenses: MonthlySummary[]
  categoryBreakdown: CategorySummary[]
  userBreakdown: UserSummary[]
  participantFlows: FlowLink[]
}

const CHART_COLORS = [
  '#10b981',
  '#3b82f6',
  '#f59e0b',
  '#64748b',
  '#14b8a6',
  '#8b5cf6',
  '#ef4444',
  '#f97316',
]

const tooltipStyle = {
  backgroundColor: 'hsl(var(--card))',
  border: '1px solid hsl(var(--border))',
  borderRadius: '8px',
  fontSize: '12px',
}

function getInitials(name: string | null | undefined): string {
  if (!name) return '?'
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
}

export default function InsightsPage() {
  const [summary, setSummary] = useState<InsightsSummary | null>(null)
  const [groups, setGroups] = useState<Group[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filters, setFilters] = useState(() => ({
    from: toLocalDateInputValue(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)),
    to: toLocalDateInputValue(new Date()),
    groupId: 'all',
    currency: 'all',
  }))

  useEffect(() => {
    async function fetchGroups() {
      try {
        const response = await fetch('/api/groups')
        if (response.ok) {
          const data = await response.json()
          setGroups(Array.isArray(data) ? data : [])
        }
      } catch (err) {
        console.error('Error fetching groups:', err)
      }
    }

    fetchGroups()
  }, [])

  const fetchSummary = async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      if (filters.from) params.append('from', localStartOfDayIso(filters.from))
      if (filters.to) params.append('to', localEndOfDayIso(filters.to))
      if (filters.groupId && filters.groupId !== 'all') params.append('groupId', filters.groupId)
      if (filters.currency && filters.currency !== 'all') {
        params.append('currency', filters.currency)
      }
      params.append('tz', getUserTimeZone())

      const response = await fetch(`/api/reports/summary?${params}`)
      if (!response.ok) {
        throw new Error('Failed to load insights summary')
      }
      const data = await response.json()
      setSummary(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error fetching summary')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchSummary()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleFilterChange = (key: string, value: string) => {
    setFilters((prev) => ({ ...prev, [key]: value }))
  }

  if (loading && !summary) {
    return <InsightsLoading />
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-medium tracking-tight text-foreground sm:text-3xl">Insights</h1>

      {/* Filters */}
      <search>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarIcon
                className="h-4 w-4 text-muted-foreground"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <span>Reporting window</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <div className="space-y-2">
                <Label htmlFor="from-date" className="text-xs text-muted-foreground">
                  From date
                </Label>
                <Input
                  id="from-date"
                  type="date"
                  value={filters.from}
                  onChange={(e) => handleFilterChange('from', e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="to-date" className="text-xs text-muted-foreground">
                  To date
                </Label>
                <Input
                  id="to-date"
                  type="date"
                  value={filters.to}
                  onChange={(e) => handleFilterChange('to', e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="group-select" className="text-xs text-muted-foreground">
                  Group
                </Label>
                <Select
                  value={filters.groupId}
                  onValueChange={(value) => handleFilterChange('groupId', value)}
                >
                  <SelectTrigger id="group-select">
                    <SelectValue placeholder="All groups" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All groups</SelectItem>
                    {groups.map((group) => (
                      <SelectItem key={group.id} value={group.id}>
                        <span className="flex items-center gap-2">
                          <span
                            className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-border/60"
                            style={{ backgroundColor: group.iconColor || undefined }}
                          >
                            <GroupIcon
                              name={group.iconEmoji || DEFAULT_GROUP_ICON}
                              className="h-3 w-3"
                            />
                          </span>
                          <span>{group.name}</span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="currency-select" className="text-xs text-muted-foreground">
                  Currency
                </Label>
                <Select
                  value={filters.currency}
                  onValueChange={(value) => handleFilterChange('currency', value)}
                >
                  <SelectTrigger id="currency-select">
                    <SelectValue placeholder="All currencies" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All currencies</SelectItem>
                    {(summary?.availableCurrencies && summary.availableCurrencies.length > 0
                      ? summary.availableCurrencies
                      : ['INR']
                    ).map((cur) => (
                      <SelectItem key={cur} value={cur}>
                        {cur}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-end">
                <Button onClick={fetchSummary} disabled={loading} className="w-full">
                  {loading ? 'Updating...' : 'Apply filters'}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </search>

      {error && (
        <Card className="border-destructive">
          <CardContent className="text-sm text-destructive">{error}</CardContent>
        </Card>
      )}

      {summary && (
        <>
          {/* Summary KPI Strip */}
          {(() => {
            const primaryCurrency = summary.primaryCurrency || DEFAULT_GROUP_CURRENCY
            const extraCurrencies = (summary.totalsByCurrency || []).slice(1)
            return (
              <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
                <div className="bg-card p-5">
                  <p className="text-xs font-medium text-muted-foreground">Amount paid</p>
                  <p className="num mt-2 font-mono text-2xl font-medium text-foreground">
                    {formatCurrency(summary.totalPaid, primaryCurrency)}
                  </p>
                  {extraCurrencies.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5">
                      {extraCurrencies.map((c) => (
                        <span
                          key={c.currency}
                          className="num font-mono text-xs text-muted-foreground"
                        >
                          {formatCurrency(c.totalPaid, c.currency)}
                        </span>
                      ))}
                    </div>
                  )}
                  <p className="mt-1 text-xs text-muted-foreground">Total expenses paid by you</p>
                </div>

                <div className="bg-card p-5">
                  <p className="text-xs font-medium text-muted-foreground">Your total share</p>
                  <p className="num mt-2 font-mono text-2xl font-medium text-foreground">
                    {formatCurrency(summary.totalOwed, primaryCurrency)}
                  </p>
                  {extraCurrencies.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5">
                      {extraCurrencies.map((c) => (
                        <span
                          key={c.currency}
                          className="num font-mono text-xs text-muted-foreground"
                        >
                          {formatCurrency(c.totalOwed, c.currency)}
                        </span>
                      ))}
                    </div>
                  )}
                  <p className="mt-1 text-xs text-muted-foreground">Owed across group splits</p>
                </div>

                <div className="bg-card p-5">
                  <p className="text-xs font-medium text-muted-foreground">Settlement impact</p>
                  <p className="num mt-2 font-mono text-2xl font-medium text-foreground">
                    {summary.settlementImpact >= 0 ? '+' : ''}
                    {formatCurrency(summary.settlementImpact, primaryCurrency)}
                  </p>
                  {extraCurrencies.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5">
                      {extraCurrencies.map((c) => (
                        <span
                          key={c.currency}
                          className="num font-mono text-xs text-muted-foreground"
                        >
                          {c.settlementImpact >= 0 ? '+' : ''}
                          {formatCurrency(c.settlementImpact, c.currency)}
                        </span>
                      ))}
                    </div>
                  )}
                  <p className="num mt-1 font-mono text-xs text-muted-foreground">
                    Paid {formatCurrency(summary.settlementsPaid, primaryCurrency)} · Recv{' '}
                    {formatCurrency(summary.settlementsReceived, primaryCurrency)}
                  </p>
                </div>

                <div className="bg-card p-5">
                  <p className="text-xs font-medium text-muted-foreground">Net position</p>
                  <p
                    className={`num mt-2 font-mono text-2xl font-medium ${
                      summary.netBalance > 0.005
                        ? 'text-primary'
                        : summary.netBalance < -0.005
                          ? 'text-destructive'
                          : 'text-foreground'
                    }`}
                  >
                    {summary.netBalance > 0 ? '+' : ''}
                    {formatCurrency(summary.netBalance, primaryCurrency)}
                  </p>
                  {extraCurrencies.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5">
                      {extraCurrencies.map((c) => (
                        <span
                          key={c.currency}
                          className={`num font-mono text-xs font-medium ${
                            c.netBalance > 0.005
                              ? 'text-primary'
                              : c.netBalance < -0.005
                                ? 'text-destructive'
                                : 'text-muted-foreground'
                          }`}
                        >
                          {c.netBalance > 0 ? '+' : ''}
                          {formatCurrency(c.netBalance, c.currency)}
                        </span>
                      ))}
                    </div>
                  )}
                  <p className="mt-1 text-xs text-muted-foreground">
                    {Math.abs(summary.netBalance) <= 0.005
                      ? 'All settled'
                      : summary.netBalance > 0
                        ? 'Owed to you'
                        : 'You owe'}
                  </p>
                </div>
              </div>
            )
          })()}

          {/* Monthly volume — hero chart */}
          <Card>
            <CardHeader>
              <CardTitle>Monthly volume</CardTitle>
              <CardDescription>
                Group expense total per month across the selected window
              </CardDescription>
            </CardHeader>
            <CardContent>
              <MonthlyExpensesChart
                data={summary.monthlyExpenses}
                currency={summary.primaryCurrency || DEFAULT_GROUP_CURRENCY}
              />
            </CardContent>
          </Card>

          {/* 1. By group — pie chart + list */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Layers
                  className="h-4 w-4 text-muted-foreground"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <span>By group</span>
              </CardTitle>
              <CardDescription>Total spend and your paid vs share per group</CardDescription>
            </CardHeader>
            <CardContent>
              {summary.topGroups.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  No spending activity in selected period
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
                  <div className="h-64 lg:col-span-2 lg:h-auto lg:min-h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={summary.topGroups}
                          dataKey="totalAmount"
                          nameKey="name"
                          innerRadius="52%"
                          outerRadius="82%"
                          paddingAngle={2}
                          strokeWidth={0}
                        >
                          {summary.topGroups.map((group, i) => (
                            <Cell
                              key={group.id}
                              fill={CHART_COLORS[i % CHART_COLORS.length]}
                              fillOpacity={0.85}
                            />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(value: number, name: string) => [
                            formatCurrency(
                              value,
                              summary.primaryCurrency || DEFAULT_GROUP_CURRENCY
                            ),
                            name,
                          ]}
                          contentStyle={tooltipStyle}
                        />
                        <Legend
                          wrapperStyle={{ fontSize: '12px' }}
                          formatter={(value: string) => (
                            <span className="text-foreground">{value}</span>
                          )}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="divide-y divide-border/70 lg:col-span-3">
                    {summary.topGroups.map((group) => {
                      const currency = group.currency || DEFAULT_GROUP_CURRENCY
                      return (
                        <div
                          key={group.id}
                          className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/70"
                              style={{ backgroundColor: group.iconColor || undefined }}
                            >
                              <GroupIcon
                                name={group.iconEmoji || DEFAULT_GROUP_ICON}
                                className="h-4 w-4"
                              />
                            </span>
                            <div className="min-w-0">
                              <Link
                                href={`/groups/${group.id}`}
                                className="block truncate text-sm font-medium text-foreground transition-colors hover:text-primary"
                              >
                                {group.name}
                              </Link>
                              <p className="num font-mono text-xs text-muted-foreground">
                                Paid {formatCurrency(group.userPaid, currency)} · Share{' '}
                                {formatCurrency(group.userOwed, currency)}
                              </p>
                            </div>
                          </div>
                          <span className="num shrink-0 font-mono text-sm font-medium text-foreground">
                            {formatCurrency(group.totalAmount, currency)}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* 2. By participant — sankey + table on one row */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Waypoints
                  className="h-4 w-4 text-muted-foreground"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <span>By participant</span>
              </CardTitle>
              <CardDescription>
                Share flows between payers and participants, plus net positions
              </CardDescription>
            </CardHeader>
            <CardContent>
              {summary.userBreakdown.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  No participant activity in selected period
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
                  <div className="lg:col-span-3">
                    <FlowSankey
                      flows={summary.participantFlows}
                      currency={summary.primaryCurrency || DEFAULT_GROUP_CURRENCY}
                    />
                  </div>
                  <div className="divide-y divide-border/70 lg:col-span-2">
                    {summary.userBreakdown.map((u) => (
                      <div
                        key={u.id}
                        className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <Avatar className="h-8 w-8 shrink-0 border border-border">
                            <AvatarImage src={u.image || undefined} />
                            <AvatarFallback className="text-xs font-medium">
                              {getInitials(u.name)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-sm font-medium text-foreground">
                                {u.name}
                              </span>
                              {u.isOffline && (
                                <span className="text-xs text-muted-foreground">(Offline)</span>
                              )}
                            </div>
                            <p className="num font-mono text-xs text-muted-foreground">
                              Paid{' '}
                              {formatCurrency(
                                u.totalPaid,
                                summary.primaryCurrency || DEFAULT_GROUP_CURRENCY
                              )}{' '}
                              · Owed{' '}
                              {formatCurrency(
                                u.totalOwed,
                                summary.primaryCurrency || DEFAULT_GROUP_CURRENCY
                              )}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`num shrink-0 font-mono text-sm font-medium ${
                            u.netBalance > 0.005
                              ? 'text-primary'
                              : u.netBalance < -0.005
                                ? 'text-destructive'
                                : 'text-muted-foreground'
                          }`}
                        >
                          {u.netBalance > 0 ? '+' : ''}
                          {formatCurrency(
                            u.netBalance,
                            summary.primaryCurrency || DEFAULT_GROUP_CURRENCY
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* 3. By category — pie chart + list */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TagIcon
                  className="h-4 w-4 text-muted-foreground"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <span>By category</span>
              </CardTitle>
              <CardDescription>Expense distribution across categories</CardDescription>
            </CardHeader>
            <CardContent>
              {summary.categoryBreakdown.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  No categorized expenses in selected period
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
                  <div className="h-64 lg:col-span-2 lg:h-auto lg:min-h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={summary.categoryBreakdown}
                          dataKey="totalAmount"
                          nameKey="category"
                          innerRadius="52%"
                          outerRadius="82%"
                          paddingAngle={2}
                          strokeWidth={0}
                        >
                          {summary.categoryBreakdown.map((cat, i) => (
                            <Cell
                              key={cat.category}
                              fill={CHART_COLORS[i % CHART_COLORS.length]}
                              fillOpacity={0.85}
                            />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(value: number, name: string) => [
                            formatCurrency(
                              value,
                              summary.primaryCurrency || DEFAULT_GROUP_CURRENCY
                            ),
                            name,
                          ]}
                          contentStyle={tooltipStyle}
                        />
                        <Legend
                          wrapperStyle={{ fontSize: '12px' }}
                          formatter={(value: string) => (
                            <span className="text-foreground">{value}</span>
                          )}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="divide-y divide-border/70 lg:col-span-3">
                    {summary.categoryBreakdown.map((cat, i) => (
                      <div
                        key={cat.category}
                        className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{
                              backgroundColor: CHART_COLORS[i % CHART_COLORS.length],
                            }}
                            aria-hidden="true"
                          />
                          <span className="truncate text-sm font-medium text-foreground">
                            {cat.category}
                          </span>
                          <span className="num shrink-0 font-mono text-xs text-muted-foreground">
                            {cat.count} entr{cat.count === 1 ? 'y' : 'ies'}
                          </span>
                        </div>
                        <span className="num shrink-0 font-mono text-sm font-medium text-foreground">
                          {formatCurrency(
                            cat.totalAmount,
                            summary.primaryCurrency || DEFAULT_GROUP_CURRENCY
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}

function MonthlyExpensesChart({ data, currency }: { data: MonthlySummary[]; currency: string }) {
  const maxAmount = Math.max(...data.map((d) => d.totalAmount), 0)

  return (
    <div className="space-y-4">
      <div className="relative flex h-72 items-end justify-between gap-3 border-b border-border/80 pb-3 pt-4">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-3 top-4 flex flex-col justify-between"
        >
          <div className="border-t border-dashed border-border/50" />
          <div className="border-t border-dashed border-border/50" />
          <div className="border-t border-dashed border-border/50" />
        </div>

        {data.map((month) => {
          const height = maxAmount > 0 ? (month.totalAmount / maxAmount) * 100 : 0
          const isPeak = maxAmount > 0 && month.totalAmount === maxAmount

          return (
            <div
              key={month.month}
              className="relative z-10 flex h-full flex-1 flex-col items-center justify-end gap-2"
            >
              <span className="num font-mono text-[11px] text-muted-foreground">
                {formatCurrency(month.totalAmount, currency)}
              </span>
              <div className="flex w-full flex-1 items-end">
                <div
                  className={`w-full rounded-t-md transition-colors ${
                    isPeak ? 'bg-primary' : 'bg-foreground/20 hover:bg-foreground/35'
                  }`}
                  style={{ height: `${Math.max(height, month.totalAmount > 0 ? 4 : 2)}%` }}
                  title={`${month.month}: ${formatCurrency(month.totalAmount, currency)}`}
                />
              </div>
              <div className="font-mono text-xs text-muted-foreground">
                {month.month.split(' ')[0]}
              </div>
            </div>
          )
        })}
      </div>

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>Peak month highlighted</span>
        <span className="num font-mono">Max {formatCurrency(maxAmount, currency)}</span>
      </div>
    </div>
  )
}
