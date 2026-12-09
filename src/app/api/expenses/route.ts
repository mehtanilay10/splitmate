import { NextResponse } from 'next/server'
import { z } from 'zod'
import { Prisma } from '@prisma/client'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { resolveSafeTimeZone, zonedDateRangeBound } from '@/lib/date'
import { createExpenseSchema, createValidatedExpense } from '@/lib/expense-persistence'

const getExpensesQuerySchema = z.object({
  groupId: z.string().optional(),
  q: z.string().trim().max(200).optional(),
  category: z.string().trim().max(50).optional(),
  involved: z.enum(['all', 'paid_by_me', 'involves_me']).optional(),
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

// GET /api/expenses - Get expenses with filters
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

    const rawQuery = {
      groupId: getParam('groupId'),
      q: getParam('q'),
      category: getParam('category'),
      involved: getParam('involved'),
      dateFrom: getParam('dateFrom'),
      dateTo: getParam('dateTo'),
      tz: getParam('tz'),
      page: getParam('page'),
      limit: getParam('limit'),
    }
    const queryResult = getExpensesQuerySchema.safeParse(rawQuery)

    if (!queryResult.success) {
      console.error('Invalid query parameters:', {
        rawQuery,
        issues: queryResult.error.issues,
      })
      return NextResponse.json(
        {
          error: 'Invalid query parameters',
          details: queryResult.error.issues,
        },
        { status: 400 }
      )
    }

    const { groupId, q, category, involved, dateFrom, dateTo, tz, page, limit } = queryResult.data
    const timeZone = resolveSafeTimeZone(tz)

    // Build where clause. Without a group filter this is the user's personal
    // ledger (expenses they paid or shared). With a groupId it returns every
    // expense in that group — the caller already verified membership below.
    const where: Prisma.ExpenseWhereInput = {}
    const andClauses: Prisma.ExpenseWhereInput[] = []

    if (groupId) {
      // Verify user is a member of the group
      const membership = await prisma.groupMember.findFirst({
        where: {
          userId: userId,
          groupId,
        },
      })

      if (!membership) {
        return NextResponse.json({ error: 'You are not a member of this group' }, { status: 403 })
      }

      where.groupId = groupId
    } else {
      where.OR = [
        { participants: { some: { userId } } },
        { participants: { some: { offlineUser: { boundUserId: userId } } } },
        { paidById: userId },
        { paidByOfflineUser: { boundUserId: userId } },
      ]
    }

    if (category && category.toUpperCase() !== 'ALL') {
      where.category = { equals: category, mode: 'insensitive' }
    }

    if (involved === 'paid_by_me') {
      andClauses.push({
        OR: [{ paidById: userId }, { paidByOfflineUser: { boundUserId: userId } }],
      })
    } else if (involved === 'involves_me') {
      andClauses.push({
        OR: [
          { participants: { some: { userId } } },
          { participants: { some: { offlineUser: { boundUserId: userId } } } },
          { paidById: userId },
          { paidByOfflineUser: { boundUserId: userId } },
        ],
      })
    }

    if (q) {
      andClauses.push({
        OR: [
          { description: { contains: q, mode: 'insensitive' } },
          { category: { contains: q, mode: 'insensitive' } },
        ],
      })
    }

    if (andClauses.length > 0) {
      where.AND = andClauses
    }

    if (dateFrom || dateTo) {
      where.date = {}
      if (dateFrom) {
        const parsedFrom = zonedDateRangeBound(dateFrom, 'start', timeZone)
        if (!parsedFrom) {
          return NextResponse.json({ error: 'Invalid dateFrom parameter' }, { status: 400 })
        }
        where.date.gte = parsedFrom
      }
      if (dateTo) {
        const parsedTo = zonedDateRangeBound(dateTo, 'end', timeZone)
        if (!parsedTo) {
          return NextResponse.json({ error: 'Invalid dateTo parameter' }, { status: 400 })
        }
        where.date.lte = parsedTo
      }
    }

    // Get expenses with pagination using more efficient query
    const [expenses, totalCount] = await Promise.all([
      prisma.expense.findMany({
        where,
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
            select: { id: true, name: true, email: true, image: true },
          },
          paidByOfflineUser: {
            select: { id: true, name: true, boundUserId: true },
          },
          participants: {
            where: {
              OR: [{ userId }, { offlineUser: { boundUserId: userId } }],
            },
            select: {
              userId: true,
              owedAmount: true,
              user: {
                select: { id: true, name: true, email: true, image: true },
              },
              offlineUser: {
                select: { id: true, name: true, boundUserId: true },
              },
            },
          },
          _count: {
            select: {
              participants: true,
            },
          },
        },
        orderBy: { date: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.expense.count({ where }),
    ])

    // Calculate user's share for each expense (summing direct + any bound offline shares)
    const expensesWithUserShare = expenses.map((expense) => {
      const userShare = expense.participants.reduce(
        (sum, p) => sum + parseFloat(p.owedAmount.toString()),
        0
      )
      const userInvolved =
        expense.paidById === userId ||
        expense.paidByOfflineUser?.boundUserId === userId ||
        expense.participants.length > 0
      return {
        ...expense,
        userShare,
        userInvolved,
        participantCount: expense._count.participants,
      }
    })

    return NextResponse.json({
      expenses: expensesWithUserShare,
      pagination: {
        page,
        limit,
        total: totalCount,
        pages: Math.ceil(totalCount / limit),
      },
    })
  } catch (error) {
    console.error('Error fetching expenses:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// POST /api/expenses - Create a new expense
export async function POST(request: Request) {
  try {
    const session = await auth()

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const userId = session.user.id // Type-safe after the guard above

    const body = await request.json()
    const validatedData = createExpenseSchema.parse(body)

    const result = await createValidatedExpense({
      userId,
      input: validatedData,
    })

    if (!result.ok) {
      return NextResponse.json(
        {
          error: result.error,
          ...(result.details ? { details: result.details } : {}),
        },
        { status: result.status }
      )
    }

    return NextResponse.json(
      {
        success: true,
        expense: result.expense,
      },
      { status: 201 }
    )
  } catch (error) {
    console.error('Create expense error:', error)

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        {
          error: 'Invalid request data',
          details: error.issues,
        },
        { status: 400 }
      )
    }

    return NextResponse.json(
      {
        error: 'An unexpected error occurred. Please try again.',
      },
      { status: 500 }
    )
  }
}
