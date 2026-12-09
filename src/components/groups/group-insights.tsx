'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { sankey, sankeyLinkHorizontal } from 'd3-sankey'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatCurrency } from '@/lib/utils'
import { getUserTimeZone } from '@/lib/date'
import { AlertCircle, TagIcon, Waypoints } from 'lucide-react'

interface CategorySummary {
  category: string
  totalAmount: number
  count: number
}

interface FlowLink {
  source: string
  target: string
  value: number
}

interface GroupInsightsResponse {
  expenseCount: number
  categoryBreakdown: CategorySummary[]
  participantFlows: FlowLink[]
}

export interface GroupInsightsProps {
  groupId: string
  currency: string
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

const ACCENT_COLOR = 'hsl(var(--primary))'
const NEUTRAL_SERIES = [
  'hsl(var(--foreground) / 0.55)',
  'hsl(var(--foreground) / 0.42)',
  'hsl(var(--foreground) / 0.32)',
  'hsl(var(--foreground) / 0.24)',
  'hsl(var(--foreground) / 0.18)',
  'hsl(var(--foreground) / 0.14)',
]
const PAYER_COLOR = 'hsl(var(--foreground) / 0.35)'
const OTHER_COLOR = 'hsl(var(--muted-foreground) / 0.4)'
const MAX_SERIES = 7
const SANKEY_WIDTH = 960
const SANKEY_NODE_WIDTH = 14
const SANKEY_NODE_PADDING = 18
const SANKEY_LEFT_PAD = 150
const SANKEY_RIGHT_PAD = 140

interface SankeyNodeDatum {
  name: string
}

interface SankeyLinkDatum {
  source: string
  target: string
  value: number
}

export function GroupInsightsSkeleton() {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-3.5 w-72" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-64 w-full rounded-lg" />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-3.5 w-60" />
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
            <div className="flex items-center justify-center lg:col-span-2">
              <Skeleton className="h-48 w-48 rounded-full" />
            </div>
            <div className="divide-y divide-border/70 lg:col-span-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between py-3 first:pt-0 last:pb-0"
                >
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-4 w-20" />
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

export function GroupInsights({ groupId, currency }: GroupInsightsProps) {
  const [data, setData] = useState<GroupInsightsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadInsights = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const tz = encodeURIComponent(getUserTimeZone())
      const res = await fetch(`/api/reports/summary?groupId=${groupId}&allTime=true&tz=${tz}`)
      if (!res.ok) {
        throw new Error('Failed to load group insights')
      }
      const json = await res.json()
      setData({
        expenseCount: Number(json.expenseCount || 0),
        categoryBreakdown: Array.isArray(json.categoryBreakdown) ? json.categoryBreakdown : [],
        participantFlows: Array.isArray(json.participantFlows) ? json.participantFlows : [],
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load group insights')
    } finally {
      setLoading(false)
    }
  }, [groupId])

  useEffect(() => {
    loadInsights()
  }, [loadInsights])

  const { categoryRows, totalSpend, sankeyNodes, sankeyLinks, seriesKeys } = useMemo(() => {
    if (!data) {
      return {
        categoryRows: [],
        totalSpend: 0,
        sankeyNodes: [],
        sankeyLinks: [],
        seriesKeys: [],
      }
    }

    const totalSpend = data.categoryBreakdown.reduce((s, c) => s + c.totalAmount, 0)
    const categoryRows = data.categoryBreakdown.map((c) => ({
      category: c.category || 'General',
      total: Math.round(c.totalAmount * 100) / 100,
      pct: totalSpend > 0 ? (c.totalAmount / totalSpend) * 100 : 0,
    }))

    const participantTotals = new Map<string, number>()
    for (const f of data.participantFlows) {
      participantTotals.set(f.target, (participantTotals.get(f.target) ?? 0) + f.value)
    }
    const topParticipants = [...participantTotals.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, MAX_SERIES)
      .map(([name]) => name)
    const topSet = new Set(topParticipants)
    const seriesKeys = [...topParticipants]
    const hasOthers = data.participantFlows.some((f) => !topSet.has(f.target))
    if (hasOthers) seriesKeys.push('Others')

    const payerTotals = new Map<string, number>()
    const flowMap = new Map<string, Map<string, number>>()
    for (const f of data.participantFlows) {
      payerTotals.set(f.source, (payerTotals.get(f.source) ?? 0) + f.value)
      const row = flowMap.get(f.source) ?? new Map<string, number>()
      const key = topSet.has(f.target) ? f.target : 'Others'
      row.set(key, (row.get(key) ?? 0) + f.value)
      flowMap.set(f.source, row)
    }

    const nodeNames = new Set<string>()
    const links: SankeyLinkDatum[] = []

    const payerNames = [...flowMap.keys()].sort(
      (a, b) => (payerTotals.get(b) ?? 0) - (payerTotals.get(a) ?? 0)
    )
    for (const payer of payerNames) {
      const payerNode = `payer:${payer}`
      nodeNames.add(payerNode)
      const row = flowMap.get(payer)!
      for (const [participant, amount] of [...row.entries()].sort((a, b) => b[1] - a[1])) {
        if (amount <= 0) continue
        const participantNode = `owe:${participant}`
        nodeNames.add(participantNode)
        links.push({ source: payerNode, target: participantNode, value: amount })
      }
    }

    return {
      categoryRows,
      totalSpend,
      sankeyNodes: [...nodeNames].map((name) => ({ name })),
      sankeyLinks: links,
      seriesKeys,
    }
  }, [data])

  const sankeyLayout = useMemo(() => {
    if (sankeyNodes.length === 0 || sankeyLinks.length === 0) return null

    const leftCount = sankeyNodes.filter((n) => n.name.startsWith('payer:')).length
    const rightCount = sankeyNodes.length - leftCount
    const maxColumn = Math.max(leftCount, rightCount, 1)
    const height = Math.min(680, Math.max(320, maxColumn * 44))

    const layout = sankey<SankeyNodeDatum, SankeyLinkDatum>()
      .nodeWidth(SANKEY_NODE_WIDTH)
      .nodePadding(SANKEY_NODE_PADDING)
      .nodeId((d) => d.name)
      .extent([
        [SANKEY_LEFT_PAD, 1],
        [SANKEY_WIDTH - SANKEY_RIGHT_PAD, height - 1],
      ])
    const { nodes, links } = layout({
      nodes: sankeyNodes.map((n) => ({ ...n })),
      links: sankeyLinks.map((l) => ({ ...l })),
    })
    const linkPath = sankeyLinkHorizontal<SankeyNodeDatum, SankeyLinkDatum>()
    return { nodes, links, linkPath, height }
  }, [sankeyNodes, sankeyLinks])

  const colorFor = (key: string, index: number) => {
    if (key === 'Others') return OTHER_COLOR
    if (index === 0) return ACCENT_COLOR
    return NEUTRAL_SERIES[(index - 1) % NEUTRAL_SERIES.length]
  }

  const displayName = (raw: string) => raw.replace(/^(payer|owe):/, '')

  if (loading) {
    return <GroupInsightsSkeleton />
  }

  if (error) {
    return (
      <Card>
        <CardContent className="space-y-3 py-12 text-center">
          <AlertCircle className="mx-auto h-6 w-6 text-destructive" aria-hidden="true" />
          <p className="text-sm font-medium text-destructive">{error}</p>
          <Button variant="outline" size="sm" onClick={loadInsights}>
            Try again
          </Button>
        </CardContent>
      </Card>
    )
  }

  if (!data || data.expenseCount === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-sm text-muted-foreground">
          <TagIcon
            className="mx-auto mb-3 h-6 w-6 text-muted-foreground/70"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <p>No expenses yet — insights appear once the group starts splitting costs.</p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Waypoints
              className="h-4 w-4 text-muted-foreground"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <span>Who covered what</span>
          </CardTitle>
          <CardDescription>
            Share flows from payers on the left to participants on the right
          </CardDescription>
        </CardHeader>
        <CardContent>
          {sankeyLayout ? (
            <div className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${SANKEY_WIDTH} ${sankeyLayout.height}`}
                className="h-auto w-full min-w-[640px]"
                role="img"
                aria-label="Sankey diagram of expense shares by payer and participant"
              >
                {sankeyLayout.links.map((link, i) => {
                  const sourceNode = link.source as unknown as { name: string }
                  const targetNode = link.target as unknown as { name: string }
                  const sourceName = displayName(sourceNode.name)
                  const targetName = displayName(targetNode.name)
                  const linkIdx = seriesKeys.indexOf(
                    targetName === 'Others' ? 'Others' : targetName
                  )
                  const color = linkIdx >= 0 ? colorFor(seriesKeys[linkIdx], linkIdx) : OTHER_COLOR
                  return (
                    <path
                      key={i}
                      d={sankeyLayout.linkPath(link as never) ?? ''}
                      fill="none"
                      stroke={color}
                      strokeOpacity={linkIdx === 0 ? 0.34 : 0.24}
                      strokeWidth={Math.max(1, (link as { width?: number }).width ?? 1)}
                    >
                      <title>
                        {sourceName} → {targetName}: {formatCurrency(link.value, currency)}
                      </title>
                    </path>
                  )
                })}
                {sankeyLayout.nodes.map((node, i) => {
                  const isParticipant = node.name.startsWith('owe:')
                  const rawName = displayName(node.name)
                  const name = rawName.length > 22 ? `${rawName.slice(0, 21)}…` : rawName
                  const seriesIdx = seriesKeys.indexOf(rawName)
                  const color = isParticipant
                    ? seriesIdx >= 0
                      ? colorFor(seriesKeys[seriesIdx], seriesIdx)
                      : OTHER_COLOR
                    : PAYER_COLOR
                  const x = node.x0 ?? 0
                  const x1 = node.x1 ?? x + SANKEY_NODE_WIDTH
                  const y0 = node.y0 ?? 0
                  const y1 = node.y1 ?? 0
                  const cy = (y0 + y1) / 2
                  const labelX = isParticipant ? x1 + 8 : x - 8
                  return (
                    <g key={i}>
                      <rect
                        x={x}
                        y={y0}
                        width={Math.max(1, x1 - x)}
                        height={Math.max(1, y1 - y0)}
                        rx={3}
                        fill={color}
                        fillOpacity={isParticipant ? 0.92 : 0.85}
                      >
                        <title>
                          {rawName}: {formatCurrency(node.value ?? 0, currency)}
                        </title>
                      </rect>
                      <text
                        x={labelX}
                        y={cy}
                        textAnchor={isParticipant ? 'start' : 'end'}
                        dominantBaseline="middle"
                        className="fill-muted-foreground"
                        fontSize={12}
                      >
                        {name}
                      </text>
                      <text
                        x={labelX}
                        y={cy + 14}
                        textAnchor={isParticipant ? 'start' : 'end'}
                        dominantBaseline="middle"
                        className="num fill-foreground/75"
                        fontSize={11}
                        fontFamily="var(--font-mono)"
                      >
                        {formatCurrency(node.value ?? 0, currency)}
                      </text>
                    </g>
                  )
                })}
              </svg>
            </div>
          ) : (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Not enough share data to draw the flow diagram yet
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TagIcon
              className="h-4 w-4 text-muted-foreground"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <span>Spending by category</span>
          </CardTitle>
          <CardDescription>
            Total recorded spend of {formatCurrency(totalSpend, currency)} across{' '}
            {data.expenseCount} expense{data.expenseCount === 1 ? '' : 's'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
            <div className="h-64 lg:col-span-2 lg:h-auto lg:min-h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryRows}
                    dataKey="total"
                    nameKey="category"
                    innerRadius="52%"
                    outerRadius="82%"
                    paddingAngle={2}
                    strokeWidth={0}
                  >
                    {categoryRows.map((row, i) => (
                      <Cell
                        key={row.category}
                        fill={CHART_COLORS[i % CHART_COLORS.length]}
                        fillOpacity={0.85}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: number, name: string) => [
                      formatCurrency(value, currency),
                      name,
                    ]}
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: '12px' }}
                    formatter={(value: string) => <span className="text-foreground">{value}</span>}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="divide-y divide-border/70 lg:col-span-3">
              {categoryRows.map((row, idx) => (
                <div
                  key={row.category}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                      aria-hidden="true"
                    />
                    <span className="truncate text-sm font-medium text-foreground">
                      {row.category}
                    </span>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="num font-mono text-sm font-medium text-foreground">
                      {formatCurrency(row.total, currency)}
                    </span>
                    <span className="num ml-2 font-mono text-xs text-muted-foreground">
                      {row.pct.toFixed(0)}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
