'use client'

import { useMemo } from 'react'
import { sankey, sankeyLinkHorizontal } from 'd3-sankey'
import { formatCurrency } from '@/lib/utils'

export interface FlowLink {
  source: string
  target: string
  value: number
}

interface FlowSankeyProps {
  flows: FlowLink[]
  currency: string
  maxParticipants?: number
}

const WIDTH = 720
const NODE_WIDTH = 12
const NODE_PADDING = 14
const LEFT_PAD = 120
const RIGHT_PAD = 110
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

interface NodeDatum {
  name: string
}

interface LinkDatum {
  source: string
  target: string
  value: number
}

const pairKey = (s: string, t: string) => JSON.stringify([s, t])

export function FlowSankey({ flows, currency, maxParticipants = 7 }: FlowSankeyProps) {
  const { nodes, links, linkPath, height, colorByTarget } = useMemo(() => {
    const empty = {
      nodes: [] as never[],
      links: [] as never[],
      linkPath: null,
      height: 280,
      colorByTarget: new Map<string, number>(),
    }
    if (flows.length === 0) return empty

    // Aggregate duplicate source/target pairs
    const merged = new Map<string, number>()
    for (const f of flows) {
      if (f.value <= 0) continue
      const key = pairKey(f.source, f.target)
      merged.set(key, (merged.get(key) ?? 0) + f.value)
    }
    if (merged.size === 0) return empty

    // Rank participants (targets) by total received; keep top N + "Others"
    const targetTotals = new Map<string, number>()
    for (const [key, value] of merged) {
      const target = (JSON.parse(key) as [string, string])[1]
      targetTotals.set(target, (targetTotals.get(target) ?? 0) + value)
    }
    const topTargets = [...targetTotals.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, maxParticipants)
      .map(([name]) => name)
    const topSet = new Set(topTargets)
    const hasOthers = [...targetTotals.keys()].some((t) => !topSet.has(t))
    const series = [...topTargets, ...(hasOthers ? ['Others'] : [])]
    const colorByTarget = new Map(series.map((name, i) => [name, i]))

    const nodeNames = new Set<string>()
    const linkPairs = new Map<string, { source: string; target: string; value: number }>()
    for (const [key, value] of merged) {
      const [source, target] = JSON.parse(key) as [string, string]
      const targetKey = topSet.has(target) ? target : 'Others'
      nodeNames.add(`payer:${source}`)
      nodeNames.add(`owe:${targetKey}`)
      const linkKey = `${source}${targetKey}`
      const existing = linkPairs.get(linkKey)
      if (existing) {
        existing.value += value
      } else {
        linkPairs.set(linkKey, {
          source: `payer:${source}`,
          target: `owe:${targetKey}`,
          value,
        })
      }
    }
    const finalLinks: LinkDatum[] = [...linkPairs.values()]

    const leftCount = [...nodeNames].filter((n) => n.startsWith('payer:')).length
    const rightCount = nodeNames.size - leftCount
    const maxColumn = Math.max(leftCount, rightCount, 1)
    const h = Math.min(560, Math.max(280, maxColumn * 40))

    const layout = sankey<NodeDatum, LinkDatum>()
      .nodeWidth(NODE_WIDTH)
      .nodePadding(NODE_PADDING)
      .nodeId((d) => d.name)
      .extent([
        [LEFT_PAD, 1],
        [WIDTH - RIGHT_PAD, h - 1],
      ])
    const { nodes: laidNodes, links: laidLinks } = layout({
      nodes: [...nodeNames].map((name) => ({ name })),
      links: finalLinks,
    })
    const linkPath = sankeyLinkHorizontal<NodeDatum, LinkDatum>()

    return { nodes: laidNodes, links: laidLinks, linkPath, height: h, colorByTarget }
  }, [flows, maxParticipants])

  if (nodes.length === 0 || links.length === 0 || !linkPath) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        Not enough share data to draw the flow diagram yet
      </p>
    )
  }

  const displayName = (raw: string) => raw.replace(/^(payer|owe):/, '')
  const shortName = (name: string) => (name.length > 20 ? `${name.slice(0, 19)}…` : name)
  const colorFor = (target: string) => {
    if (target === 'Others') return OTHER_COLOR
    const idx = colorByTarget.get(target)
    if (idx === undefined) return OTHER_COLOR
    if (idx === 0) return ACCENT_COLOR
    return NEUTRAL_SERIES[(idx - 1) % NEUTRAL_SERIES.length]
  }

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${WIDTH} ${height}`}
        className="h-auto w-full min-w-[560px]"
        role="img"
        aria-label="Flow diagram of expense shares by payer and participant"
      >
        {links.map((link, i) => {
          const sourceNode = link.source as unknown as { name: string }
          const targetNode = link.target as unknown as { name: string }
          const targetName = displayName(targetNode.name)
          const idx = colorByTarget.get(targetName)
          return (
            <path
              key={i}
              d={linkPath(link as never) ?? ''}
              fill="none"
              stroke={colorFor(targetName)}
              strokeOpacity={idx === 0 ? 0.34 : 0.24}
              strokeWidth={Math.max(1, (link as { width?: number }).width ?? 1)}
            >
              <title>
                {displayName(sourceNode.name)} → {targetName}:{' '}
                {formatCurrency(link.value, currency)}
              </title>
            </path>
          )
        })}
        {nodes.map((node, i) => {
          const isParticipant = node.name.startsWith('owe:')
          const rawName = displayName(node.name)
          const name = shortName(rawName)
          const color = isParticipant ? colorFor(rawName) : PAYER_COLOR
          const x = node.x0 ?? 0
          const x1 = node.x1 ?? x + NODE_WIDTH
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
                fillOpacity={isParticipant ? 0.9 : 0.6}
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
                className="num fill-foreground/70"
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
  )
}
