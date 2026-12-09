import { NextResponse } from 'next/server'
import { z } from 'zod'
import { Prisma, SettlementMethod } from '@prisma/client'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { resolveSafeTimeZone, zonedDateRangeBound } from '@/lib/date'
import { DEFAULT_GROUP_CURRENCY } from '@/lib/group-icons'

const getTransactionsQuerySchema = z.object({
  type: z.enum(['all', 'expense', 'settlement']).optional().default('all'),
  groupId: z.string().optional(),
  q: z.string().trim().max(200).optional(),
  category: z.string().trim().max(50).optional(),
  involved: z.enum(['all', 'paid_by_me', 'involves_me']).optional().default('all'),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  tz: z.string().optional(),
  page: z.preprocess((val) => {
    if (val === undefined || val === null) return 1
    if (Array.isArray(val)) val = val[0]
    const parsed = typeof val === 'string' ? parseInt(val, 10) : typeof val === 'number' ? val : NaN
    return isNaN(parsed) ? 1 : Math.max(1, parsed)
  }, z.number().int().min(1)),
  limit: z.preprocess((val) => {
    if (val === undefined || val === null) return 50
    if (Array.isArray(val)) val = val[0]
    const parsed = typeof val === 'string' ? parseInt(val, 10) : typeof val === 'number' ? val : NaN
    if (isNaN(parsed)) return 50
    return Math.max(1, Math.min(100, parsed))
  }, z.number().int().min(1).max(100)),
})

const SETTLEMENT_METHODS: SettlementMethod[] = ['CASH', 'UPI', 'BANK', 'OTHER']

export async function GET(request: Request) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const userId = session.user.id
    const { searchParams } = new URL(request.url)

    const getParam = (key: string) => {
      const v = searchParams.get(key)
      return v === null ? undefined : v
    }

    const queryResult = getTransactionsQuerySchema.safeParse({
      type: getParam('type'),
      groupId: getParam('groupId'),
      q: getParam('q'),
      category: getParam('category'),
      involved: getParam('involved'),
      dateFrom: getParam('dateFrom'),
      dateTo: getParam('dateTo'),
      tz: getParam('tz'),
      page: getParam('page'),
      limit: getParam('limit'),
    })

    if (!queryResult.success) {
      return NextResponse.json(
        { error: 'Invalid query parameters', details: queryResult.error.issues },
        { status: 400 }
      )
    }

    const { type, groupId, q, category, involved, dateFrom, dateTo, tz, page, limit } =
      queryResult.data
    const timeZone = resolveSafeTimeZone(tz)

    let parsedFrom: Date | null = null
    let parsedTo: Date | null = null
    if (dateFrom) {
      parsedFrom = zonedDateRangeBound(dateFrom, 'start', timeZone)
      if (!parsedFrom) {
        return NextResponse.json({ error: 'Invalid dateFrom parameter' }, { status: 400 })
      }
    }
    if (dateTo) {
      parsedTo = zonedDateRangeBound(dateTo, 'end', timeZone)
      if (!parsedTo) {
        return NextResponse.json({ error: 'Invalid dateTo parameter' }, { status: 400 })
      }
    }

    if (groupId) {
      const membership = await prisma.groupMember.findFirst({
        where: { userId, groupId },
        select: { id: true },
      })
      if (!membership) {
        return NextResponse.json({ error: 'You are not a member of this group' }, { status: 403 })
      }
    }

    const hasCategoryFilter = Boolean(category && category.toUpperCase() !== 'ALL')
    const includeExpenses = type === 'all' || type === 'expense'
    const includeSettlements = type === 'settlement' || (type === 'all' && !hasCategoryFilter)

    // Expense filters
    const expWhere: Prisma.ExpenseWhereInput = {}
    const expAnd: Prisma.ExpenseWhereInput[] = []

    if (groupId) {
      expWhere.groupId = groupId
    } else {
      expWhere.OR = [
        { participants: { some: { userId } } },
        { participants: { some: { offlineUser: { boundUserId: userId } } } },
        { paidById: userId },
        { paidByOfflineUser: { boundUserId: userId } },
      ]
    }

    if (hasCategoryFilter && category) {
      expWhere.category = { equals: category, mode: 'insensitive' }
    }

    if (involved === 'paid_by_me') {
      expAnd.push({
        OR: [{ paidById: userId }, { paidByOfflineUser: { boundUserId: userId } }],
      })
    } else if (involved === 'involves_me') {
      expAnd.push({
        OR: [
          { participants: { some: { userId } } },
          { participants: { some: { offlineUser: { boundUserId: userId } } } },
          { paidById: userId },
          { paidByOfflineUser: { boundUserId: userId } },
        ],
      })
    }

    if (q) {
      expAnd.push({
        OR: [
          { description: { contains: q, mode: 'insensitive' } },
          { category: { contains: q, mode: 'insensitive' } },
        ],
      })
    }

    if (expAnd.length > 0) {
      expWhere.AND = expAnd
    }

    if (parsedFrom || parsedTo) {
      expWhere.date = {
        ...(parsedFrom && { gte: parsedFrom }),
        ...(parsedTo && { lte: parsedTo }),
      }
    }

    // Settlement filters
    const settleWhere: Prisma.SettlementWhereInput = {}
    const settleAnd: Prisma.SettlementWhereInput[] = []

    if (groupId) {
      settleWhere.groupId = groupId
    } else {
      settleWhere.OR = [
        { fromUserId: userId },
        { toUserId: userId },
        { fromOfflineUser: { boundUserId: userId } },
        { toOfflineUser: { boundUserId: userId } },
      ]
    }

    if (involved === 'paid_by_me') {
      settleAnd.push({
        OR: [{ fromUserId: userId }, { fromOfflineUser: { boundUserId: userId } }],
      })
    } else if (involved === 'involves_me') {
      settleAnd.push({
        OR: [
          { fromUserId: userId },
          { toUserId: userId },
          { fromOfflineUser: { boundUserId: userId } },
          { toOfflineUser: { boundUserId: userId } },
        ],
      })
    }

    if (q) {
      const upperQ = q.toUpperCase()
      const matchedMethods = SETTLEMENT_METHODS.filter((m) => m.includes(upperQ))
      const qOr: Prisma.SettlementWhereInput[] = [
        { note: { contains: q, mode: 'insensitive' } },
        { fromUser: { name: { contains: q, mode: 'insensitive' } } },
        { toUser: { name: { contains: q, mode: 'insensitive' } } },
        { fromOfflineUser: { name: { contains: q, mode: 'insensitive' } } },
        { toOfflineUser: { name: { contains: q, mode: 'insensitive' } } },
      ]
      if (matchedMethods.length > 0) {
        qOr.push({ method: { in: matchedMethods } })
      }
      settleAnd.push({ OR: qOr })
    }

    if (settleAnd.length > 0) {
      settleWhere.AND = settleAnd
    }

    if (parsedFrom || parsedTo) {
      settleWhere.date = {
        ...(parsedFrom && { gte: parsedFrom }),
        ...(parsedTo && { lte: parsedTo }),
      }
    }

    const skipSingle = (page - 1) * limit
    const fetchWindow = page * limit

    const [expenseRows, expenseCount, settlementRows, settlementCount] = await Promise.all([
      includeExpenses
        ? prisma.expense.findMany({
            where: expWhere,
            select: {
              id: true,
              description: true,
              category: true,
              amount: true,
              currency: true,
              date: true,
              createdAt: true,
              group: {
                select: { id: true, name: true, iconEmoji: true, iconColor: true },
              },
              paidById: true,
              paidBy: {
                select: { id: true, name: true, image: true },
              },
              paidByOfflineUser: {
                select: { id: true, name: true, boundUserId: true },
              },
              participants: {
                where: {
                  OR: [{ userId }, { offlineUser: { boundUserId: userId } }],
                },
                select: {
                  owedAmount: true,
                },
              },
              _count: {
                select: { participants: true },
              },
            },
            orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
            skip: includeSettlements ? 0 : skipSingle,
            take: includeSettlements ? fetchWindow : limit,
          })
        : Promise.resolve([]),
      includeExpenses ? prisma.expense.count({ where: expWhere }) : Promise.resolve(0),
      includeSettlements
        ? prisma.settlement.findMany({
            where: settleWhere,
            select: {
              id: true,
              amount: true,
              method: true,
              note: true,
              date: true,
              createdAt: true,
              group: {
                select: {
                  id: true,
                  name: true,
                  currency: true,
                  iconEmoji: true,
                  iconColor: true,
                },
              },
              fromUser: { select: { id: true, name: true, image: true } },
              toUser: { select: { id: true, name: true, image: true } },
              fromOfflineUser: { select: { id: true, name: true, boundUserId: true } },
              toOfflineUser: { select: { id: true, name: true, boundUserId: true } },
            },
            orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
            skip: includeExpenses ? 0 : skipSingle,
            take: includeExpenses ? fetchWindow : limit,
          })
        : Promise.resolve([]),
      includeSettlements ? prisma.settlement.count({ where: settleWhere }) : Promise.resolve(0),
    ])

    const formattedExpenses = expenseRows.map((expense) => {
      const userShare = expense.participants.reduce(
        (sum, p) => sum + parseFloat(p.owedAmount.toString()),
        0
      )
      const userInvolved =
        expense.paidById === userId ||
        expense.paidByOfflineUser?.boundUserId === userId ||
        expense.participants.length > 0

      return {
        id: expense.id,
        kind: 'expense' as const,
        description: expense.description,
        category: expense.category,
        amount: parseFloat(expense.amount.toString()),
        currency: expense.currency,
        date: expense.date.toISOString(),
        createdAt: expense.createdAt.toISOString(),
        userShare,
        userInvolved,
        participantCount: expense._count.participants,
        group: expense.group,
        paidBy: expense.paidBy,
        paidByOfflineUser: expense.paidByOfflineUser,
      }
    })

    const formattedSettlements = settlementRows.map((s) => ({
      id: s.id,
      kind: 'settlement' as const,
      amount: parseFloat(s.amount.toString()),
      currency: s.group.currency || DEFAULT_GROUP_CURRENCY,
      method: s.method,
      note: s.note,
      date: s.date.toISOString(),
      createdAt: s.createdAt.toISOString(),
      group: {
        id: s.group.id,
        name: s.group.name,
        iconEmoji: s.group.iconEmoji,
        iconColor: s.group.iconColor,
      },
      fromUser: s.fromUser,
      toUser: s.toUser,
      fromOfflineUser: s.fromOfflineUser,
      toOfflineUser: s.toOfflineUser,
    }))

    let transactions
    if (includeExpenses && includeSettlements) {
      transactions = [...formattedExpenses, ...formattedSettlements]
        .sort((a, b) => {
          const dDiff = new Date(b.date).getTime() - new Date(a.date).getTime()
          if (dDiff !== 0) return dDiff
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        })
        .slice(skipSingle, skipSingle + limit)
    } else if (includeExpenses) {
      transactions = formattedExpenses
    } else {
      transactions = formattedSettlements
    }

    const totalCount = expenseCount + settlementCount

    return NextResponse.json({
      transactions,
      pagination: {
        page,
        limit,
        total: totalCount,
        pages: Math.max(1, Math.ceil(totalCount / limit)),
      },
    })
  } catch (error) {
    console.error('Error fetching transactions:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
