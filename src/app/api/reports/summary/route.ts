import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { z } from 'zod'
import { DEFAULT_GROUP_CURRENCY } from '@/lib/group-icons'
import { getYearMonthInTimeZone, resolveSafeTimeZone, zonedDateRangeBound } from '@/lib/date'

const summaryQuerySchema = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
  groupId: z.string().optional(),
  currency: z.string().trim().max(10).optional(),
  tz: z.string().optional(),
  allTime: z.enum(['true', 'false']).optional(),
})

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

interface FlowLink {
  source: string
  target: string
  value: number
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

interface ReportsSummary {
  primaryCurrency: string
  availableCurrencies: string[]
  totalsByCurrency: CurrencyTotals[]
  totalSpent: number
  totalPaid: number
  totalOwed: number
  settlementsPaid: number
  settlementsReceived: number
  settlementImpact: number
  netBalance: number
  expenseCount: number
  topGroups: GroupSummary[]
  monthlyExpenses: MonthlySummary[]
  categoryBreakdown: CategorySummary[]
  userBreakdown: UserSummary[]
  participantFlows: FlowLink[]
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

// GET /api/reports/summary - Get reports summary data
export async function GET(request: NextRequest) {
  try {
    const session = await auth()

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const url = new URL(request.url)
    const queryParams = summaryQuerySchema.parse({
      from: url.searchParams.get('from') || undefined,
      to: url.searchParams.get('to') || undefined,
      groupId: url.searchParams.get('groupId') || undefined,
      currency: url.searchParams.get('currency') || undefined,
      tz: url.searchParams.get('tz') || undefined,
      allTime: url.searchParams.get('allTime') || undefined,
    })

    const currencyFilter =
      queryParams.currency && queryParams.currency.toLowerCase() !== 'all'
        ? queryParams.currency.toUpperCase()
        : undefined
    const timeZone = resolveSafeTimeZone(queryParams.tz)
    const userId = session.user.id
    const isAllTime = queryParams.allTime === 'true' && Boolean(queryParams.groupId)

    // Enforce group access permission when filtering by specific groupId
    let filteredGroupCurrency: string | null = null
    if (queryParams.groupId) {
      const membership = await prisma.groupMember.findUnique({
        where: {
          userId_groupId: {
            userId,
            groupId: queryParams.groupId,
          },
        },
        select: { id: true, group: { select: { currency: true } } },
      })
      if (!membership) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
      }
      filteredGroupCurrency = membership.group.currency || DEFAULT_GROUP_CURRENCY
    }

    const now = new Date()
    const defaultFrom = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)

    const fromDate = queryParams.from
      ? zonedDateRangeBound(queryParams.from, 'start', timeZone)
      : defaultFrom
    const toDate = queryParams.to ? zonedDateRangeBound(queryParams.to, 'end', timeZone) : now

    if (!fromDate || !toDate || isNaN(fromDate.getTime()) || isNaN(toDate.getTime())) {
      return NextResponse.json({ error: 'Invalid date range' }, { status: 400 })
    }

    const groupConds: Prisma.Sql[] = [
      Prisma.sql`EXISTS (SELECT 1 FROM group_members gm WHERE gm.group_id = g.id AND gm.user_id = ${userId})`,
    ]
    if (queryParams.groupId) {
      groupConds.push(Prisma.sql`g.id = ${queryParams.groupId}`)
    }
    if (currencyFilter) {
      groupConds.push(Prisma.sql`g.currency = ${currencyFilter}`)
    }
    const groupWhereSql = Prisma.join(groupConds, ' AND ')

    const expDateFilterSql = isAllTime
      ? Prisma.empty
      : Prisma.sql`AND e.date >= ${fromDate} AND e.date <= ${toDate}`
    const settleDateFilterSql = isAllTime
      ? Prisma.empty
      : Prisma.sql`AND s.date >= ${fromDate} AND s.date <= ${toDate}`

    // Monthly bar chart window bounds (last 6 months in user's timezone)
    const currentYm = getYearMonthInTimeZone(now, timeZone)
    const [curY, curM] = currentYm.split('-').map(Number)
    const sixMonthBounds: Array<{ monthKey: string; monthName: string }> = []
    for (let i = 5; i >= 0; i--) {
      const d = new Date(Date.UTC(curY, curM - 1 - i, 15, 12, 0, 0))
      const monthKey = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
      const monthName = new Intl.DateTimeFormat('en-US', {
        timeZone: 'UTC',
        month: 'short',
        year: 'numeric',
      }).format(d)
      sixMonthBounds.push({ monthKey, monthName })
    }
    const earliestMonthStart =
      zonedDateRangeBound(`${sixMonthBounds[0].monthKey}-01`, 'start', timeZone) ??
      new Date(Date.UTC(curY, curM - 6, 1))

    const [
      categoryCurrencyRows,
      payerGroupRows,
      participantFlowRows,
      settlementRows,
      monthlyRows,
      userGroupsCurrencies,
    ] = await Promise.all([
      prisma.$queryRaw<
        Array<{ category: string; currency: string; totalAmount: number; count: number }>
      >(
        Prisma.sql`
          SELECT
            COALESCE(NULLIF(e.category, ''), 'General') AS category,
            COALESCE(g.currency, ${DEFAULT_GROUP_CURRENCY}) AS currency,
            COALESCE(SUM(e.amount), 0)::double precision AS "totalAmount",
            COUNT(*)::int AS count
          FROM expenses e
          INNER JOIN groups g ON g.id = e.group_id
          WHERE ${groupWhereSql}
            ${expDateFilterSql}
          GROUP BY 1, 2
        `
      ),

      prisma.$queryRaw<
        Array<{
          groupId: string
          groupName: string
          iconEmoji: string | null
          iconColor: string | null
          currency: string
          payerId: string | null
          payerName: string | null
          payerImage: string | null
          isOffline: boolean
          totalAmount: number
        }>
      >(
        Prisma.sql`
          SELECT
            g.id AS "groupId",
            g.name AS "groupName",
            g.icon_emoji AS "iconEmoji",
            g.icon_color AS "iconColor",
            COALESCE(g.currency, ${DEFAULT_GROUP_CURRENCY}) AS currency,
            CASE
              WHEN e.paid_by_offline_user_id IS NOT NULL THEN COALESCE(ou.bound_user_id, ou.id)
              ELSE e.paid_by_id
            END AS "payerId",
            CASE
              WHEN e.paid_by_offline_user_id IS NOT NULL THEN COALESCE(bu.name, ou.name, 'Member')
              WHEN e.paid_by_id IS NOT NULL THEN COALESCE(u.name, 'Member')
              ELSE NULL
            END AS "payerName",
            CASE
              WHEN e.paid_by_offline_user_id IS NOT NULL THEN bu.image
              WHEN e.paid_by_id IS NOT NULL THEN u.image
              ELSE NULL
            END AS "payerImage",
            (e.paid_by_offline_user_id IS NOT NULL AND ou.bound_user_id IS NULL) AS "isOffline",
            COALESCE(SUM(e.amount), 0)::double precision AS "totalAmount"
          FROM expenses e
          INNER JOIN groups g ON g.id = e.group_id
          LEFT JOIN offline_users ou ON e.paid_by_offline_user_id = ou.id
          LEFT JOIN users bu ON ou.bound_user_id = bu.id
          LEFT JOIN users u ON e.paid_by_id = u.id
          WHERE ${groupWhereSql}
            ${expDateFilterSql}
          GROUP BY 1, 2, 3, 4, 5, 6, 7, 8, 9
        `
      ),

      prisma.$queryRaw<
        Array<{
          groupId: string
          currency: string
          payerName: string | null
          participantId: string | null
          participantName: string | null
          participantImage: string | null
          isOffline: boolean
          owedAmount: number
        }>
      >(
        Prisma.sql`
          SELECT
            g.id AS "groupId",
            COALESCE(g.currency, ${DEFAULT_GROUP_CURRENCY}) AS currency,
            CASE
              WHEN e.paid_by_offline_user_id IS NOT NULL THEN COALESCE(pbu.name, pou.name, 'Member')
              WHEN e.paid_by_id IS NOT NULL THEN COALESCE(pu.name, 'Member')
              ELSE NULL
            END AS "payerName",
            CASE
              WHEN ep.user_id IS NOT NULL THEN ep.user_id
              WHEN ep.offline_user_id IS NOT NULL THEN COALESCE(oou.bound_user_id, oou.id)
              ELSE NULL
            END AS "participantId",
            CASE
              WHEN ep.user_id IS NOT NULL THEN COALESCE(eu.name, 'Member')
              WHEN ep.offline_user_id IS NOT NULL THEN COALESCE(obu.name, oou.name, 'Member')
              ELSE NULL
            END AS "participantName",
            CASE
              WHEN ep.user_id IS NOT NULL THEN eu.image
              WHEN ep.offline_user_id IS NOT NULL THEN obu.image
              ELSE NULL
            END AS "participantImage",
            (ep.user_id IS NULL AND ep.offline_user_id IS NOT NULL AND oou.bound_user_id IS NULL) AS "isOffline",
            COALESCE(SUM(ep.owed_amount), 0)::double precision AS "owedAmount"
          FROM expense_participants ep
          INNER JOIN expenses e ON ep.expense_id = e.id
          INNER JOIN groups g ON e.group_id = g.id
          LEFT JOIN offline_users pou ON e.paid_by_offline_user_id = pou.id
          LEFT JOIN users pbu ON pou.bound_user_id = pbu.id
          LEFT JOIN users pu ON e.paid_by_id = pu.id
          LEFT JOIN users eu ON ep.user_id = eu.id
          LEFT JOIN offline_users oou ON ep.offline_user_id = oou.id
          LEFT JOIN users obu ON oou.bound_user_id = obu.id
          WHERE ${groupWhereSql}
            ${expDateFilterSql}
          GROUP BY 1, 2, 3, 4, 5, 6, 7
        `
      ),

      prisma.$queryRaw<
        Array<{
          currency: string
          fromId: string | null
          toId: string | null
          totalAmount: number
        }>
      >(
        Prisma.sql`
          SELECT
            COALESCE(g.currency, ${DEFAULT_GROUP_CURRENCY}) AS currency,
            COALESCE(s.from_user_id, fou.bound_user_id, s.from_offline_user_id) AS "fromId",
            COALESCE(s.to_user_id, tou.bound_user_id, s.to_offline_user_id) AS "toId",
            COALESCE(SUM(s.amount), 0)::double precision AS "totalAmount"
          FROM settlements s
          INNER JOIN groups g ON s.group_id = g.id
          LEFT JOIN offline_users fou ON s.from_offline_user_id = fou.id
          LEFT JOIN offline_users tou ON s.to_offline_user_id = tou.id
          WHERE ${groupWhereSql}
            ${settleDateFilterSql}
          GROUP BY 1, 2, 3
        `
      ),

      isAllTime
        ? Promise.resolve<Array<{ monthKey: string; totalAmount: number }>>([])
        : prisma.$queryRaw<Array<{ monthKey: string; totalAmount: number }>>(
            Prisma.sql`
              SELECT
                TO_CHAR((e.date AT TIME ZONE 'UTC') AT TIME ZONE ${timeZone}, 'YYYY-MM') AS "monthKey",
                COALESCE(SUM(e.amount), 0)::double precision AS "totalAmount"
              FROM expenses e
              INNER JOIN groups g ON g.id = e.group_id
              WHERE ${groupWhereSql}
                AND e.date >= ${earliestMonthStart}
                AND e.date <= ${toDate}
              GROUP BY 1
            `
          ),

      prisma.group.findMany({
        where: {
          members: {
            some: { userId },
          },
        },
        select: { currency: true },
        distinct: ['currency'],
      }),
    ])

    const availableCurrencies = Array.from(
      new Set(userGroupsCurrencies.map((g) => g.currency || DEFAULT_GROUP_CURRENCY))
    ).sort()

    const currencyTotalsMap = new Map<
      string,
      {
        currency: string
        volume: number
        totalPaid: number
        totalOwed: number
        settlementsPaid: number
        settlementsReceived: number
      }
    >()
    const ensureCurrencyEntry = (cur: string) => {
      let c = currencyTotalsMap.get(cur)
      if (!c) {
        c = {
          currency: cur,
          volume: 0,
          totalPaid: 0,
          totalOwed: 0,
          settlementsPaid: 0,
          settlementsReceived: 0,
        }
        currencyTotalsMap.set(cur, c)
      }
      return c
    }

    const groupMap = new Map<string, GroupSummary>()
    const categoryMap = new Map<string, CategorySummary>()
    const userMap = new Map<string, UserSummary>()
    const flowMap = new Map<string, Map<string, number>>()

    const ensureUser = (
      id: string,
      name: string,
      isOffline: boolean,
      image?: string | null
    ): UserSummary => {
      let entry = userMap.get(id)
      if (!entry) {
        entry = {
          id,
          name,
          image: image ?? null,
          isOffline,
          totalPaid: 0,
          totalOwed: 0,
          netBalance: 0,
        }
        userMap.set(id, entry)
      } else if (!entry.image && image) {
        entry.image = image
      }
      return entry
    }

    let expenseCount = 0
    for (const row of categoryCurrencyRows) {
      const amt = Number(row.totalAmount)
      expenseCount += Number(row.count)
      ensureCurrencyEntry(row.currency).volume += amt
      const existing = categoryMap.get(row.category) || {
        category: row.category,
        totalAmount: 0,
        count: 0,
      }
      existing.totalAmount += amt
      existing.count += Number(row.count)
      categoryMap.set(row.category, existing)
    }

    for (const row of payerGroupRows) {
      const amt = Number(row.totalAmount)
      const curTotals = ensureCurrencyEntry(row.currency)
      let gSummary = groupMap.get(row.groupId)
      if (!gSummary) {
        gSummary = {
          id: row.groupId,
          name: row.groupName,
          iconEmoji: row.iconEmoji,
          iconColor: row.iconColor,
          currency: row.currency,
          totalAmount: 0,
          userPaid: 0,
          userOwed: 0,
        }
        groupMap.set(row.groupId, gSummary)
      }
      gSummary.totalAmount += amt

      if (row.payerId && row.payerName) {
        const uEntry = ensureUser(row.payerId, row.payerName, row.isOffline, row.payerImage)
        uEntry.totalPaid += amt
        if (row.payerId === userId) {
          curTotals.totalPaid += amt
          gSummary.userPaid += amt
        }
      }
    }

    for (const row of participantFlowRows) {
      const owed = Number(row.owedAmount)
      const curTotals = ensureCurrencyEntry(row.currency)
      const gSummary = groupMap.get(row.groupId)

      if (row.participantId && row.participantName) {
        const uEntry = ensureUser(
          row.participantId,
          row.participantName,
          row.isOffline,
          row.participantImage
        )
        uEntry.totalOwed += owed
        if (row.participantId === userId) {
          curTotals.totalOwed += owed
          if (gSummary) gSummary.userOwed += owed
        }
      }

      if (row.payerName && row.participantName && owed > 0) {
        const inner = flowMap.get(row.payerName) ?? new Map<string, number>()
        inner.set(row.participantName, (inner.get(row.participantName) ?? 0) + owed)
        flowMap.set(row.payerName, inner)
      }
    }

    for (const row of settlementRows) {
      const amt = Number(row.totalAmount)
      const curTotals = ensureCurrencyEntry(row.currency)

      if (row.fromId === userId) {
        curTotals.settlementsPaid += amt
      }
      if (row.toId === userId) {
        curTotals.settlementsReceived += amt
      }

      if (row.fromId && userMap.has(row.fromId)) {
        userMap.get(row.fromId)!.netBalance += amt
      }
      if (row.toId && userMap.has(row.toId)) {
        userMap.get(row.toId)!.netBalance -= amt
      }
    }

    const userBreakdown = Array.from(userMap.values())
      .map((u) => ({
        ...u,
        totalPaid: round2(u.totalPaid),
        totalOwed: round2(u.totalOwed),
        netBalance: round2(u.totalPaid - u.totalOwed + u.netBalance),
      }))
      .sort((a, b) => b.totalPaid - a.totalPaid)

    const topGroups = Array.from(groupMap.values())
      .map((g) => ({
        ...g,
        totalAmount: round2(g.totalAmount),
        userPaid: round2(g.userPaid),
        userOwed: round2(g.userOwed),
      }))
      .sort((a, b) => b.totalAmount - a.totalAmount)

    const categoryBreakdown = Array.from(categoryMap.values())
      .map((c) => ({
        ...c,
        totalAmount: round2(c.totalAmount),
      }))
      .sort((a, b) => b.totalAmount - a.totalAmount)

    const monthlyTotals: Record<string, number> = {}
    for (const row of monthlyRows) {
      monthlyTotals[row.monthKey] = Number(row.totalAmount)
    }

    const monthlyExpenses: MonthlySummary[] = sixMonthBounds.map(({ monthKey, monthName }) => ({
      month: monthName,
      totalAmount: round2(monthlyTotals[monthKey] || 0),
    }))

    const participantFlows: FlowLink[] = []
    for (const [payer, row] of flowMap) {
      for (const [participant, amount] of row) {
        participantFlows.push({
          source: payer,
          target: participant,
          value: round2(amount),
        })
      }
    }
    participantFlows.sort((a, b) => b.value - a.value)

    const totalsByCurrency: CurrencyTotals[] = Array.from(currencyTotalsMap.values())
      .sort((a, b) => b.volume - a.volume)
      .map((c) => {
        const sImpact = round2(c.settlementsPaid - c.settlementsReceived)
        return {
          currency: c.currency,
          totalPaid: round2(c.totalPaid),
          totalOwed: round2(c.totalOwed),
          settlementsPaid: round2(c.settlementsPaid),
          settlementsReceived: round2(c.settlementsReceived),
          settlementImpact: sImpact,
          netBalance: round2(c.totalPaid - c.totalOwed + sImpact),
        }
      })

    const primaryCurrency =
      currencyFilter ||
      filteredGroupCurrency ||
      totalsByCurrency[0]?.currency ||
      DEFAULT_GROUP_CURRENCY
    const primaryTotals = totalsByCurrency[0] ?? {
      currency: primaryCurrency,
      totalPaid: 0,
      totalOwed: 0,
      settlementsPaid: 0,
      settlementsReceived: 0,
      settlementImpact: 0,
      netBalance: 0,
    }

    const summary: ReportsSummary = {
      primaryCurrency,
      availableCurrencies,
      totalsByCurrency,
      totalSpent: primaryTotals.totalPaid,
      totalPaid: primaryTotals.totalPaid,
      totalOwed: primaryTotals.totalOwed,
      settlementsPaid: primaryTotals.settlementsPaid,
      settlementsReceived: primaryTotals.settlementsReceived,
      settlementImpact: primaryTotals.settlementImpact,
      netBalance: primaryTotals.netBalance,
      expenseCount,
      topGroups,
      monthlyExpenses,
      categoryBreakdown,
      userBreakdown,
      participantFlows,
    }

    return NextResponse.json(summary)
  } catch (error) {
    console.error('Error generating reports summary:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
