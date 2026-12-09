import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { createNotificationsForUsers } from '@/lib/notifications'
import { getGroupMemberBalances } from '@/lib/balances'
import { formatCurrency } from '@/lib/utils'

const createSettlementSchema = z
  .object({
    groupId: z.string().cuid(),
    fromUserId: z.string().cuid().optional(),
    toUserId: z.string().cuid().optional(),
    fromOfflineUserId: z.string().cuid().optional(),
    toOfflineUserId: z.string().cuid().optional(),
    amount: z.number().positive('Amount must be positive').max(100000000),
    method: z.enum(['CASH', 'UPI', 'BANK', 'OTHER']),
    note: z.string().max(500).optional(),
    date: z.string().optional(),
  })
  .refine(
    (d) =>
      Boolean((d.fromUserId && !d.fromOfflineUserId) || (!d.fromUserId && d.fromOfflineUserId)) &&
      Boolean((d.toUserId && !d.toOfflineUserId) || (!d.toUserId && d.toOfflineUserId)),
    { message: 'Provide exactly one from and one to (either userId or offlineUserId each)' }
  )

export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const validatedData = createSettlementSchema.parse(body)

    const groupMember = await prisma.groupMember.findUnique({
      where: {
        userId_groupId: {
          userId: session.user.id,
          groupId: validatedData.groupId,
        },
      },
      include: {
        group: { select: { currency: true } },
      },
    })

    if (!groupMember) {
      return NextResponse.json({ error: 'Not a member of this group' }, { status: 403 })
    }

    const groupCurrency = groupMember.group.currency || 'INR'

    let { fromUserId, toUserId, fromOfflineUserId, toOfflineUserId } = validatedData

    // Validate real user memberships and offline user memberships + resolve bound offline users
    if (fromUserId) {
      const m = await prisma.groupMember.findFirst({
        where: { userId: fromUserId, groupId: validatedData.groupId },
      })
      if (!m)
        return NextResponse.json(
          { error: 'Payer user is not a member of this group' },
          { status: 400 }
        )
    }
    if (toUserId) {
      const m = await prisma.groupMember.findFirst({
        where: { userId: toUserId, groupId: validatedData.groupId },
      })
      if (!m)
        return NextResponse.json(
          { error: 'Recipient user is not a member of this group' },
          { status: 400 }
        )
    }
    if (fromOfflineUserId) {
      const off = await prisma.offlineUser.findUnique({ where: { id: fromOfflineUserId } })
      if (!off || off.groupId !== validatedData.groupId) {
        return NextResponse.json(
          { error: 'Payer offline user is invalid for this group' },
          { status: 400 }
        )
      }
      if (off.boundUserId) {
        const boundMembership = await prisma.groupMember.findFirst({
          where: { userId: off.boundUserId, groupId: validatedData.groupId },
          select: { id: true },
        })
        if (boundMembership) {
          fromUserId = off.boundUserId
          fromOfflineUserId = undefined
        }
      }
    }
    if (toOfflineUserId) {
      const off = await prisma.offlineUser.findUnique({ where: { id: toOfflineUserId } })
      if (!off || off.groupId !== validatedData.groupId) {
        return NextResponse.json(
          { error: 'Recipient offline user is invalid for this group' },
          { status: 400 }
        )
      }
      if (off.boundUserId) {
        const boundMembership = await prisma.groupMember.findFirst({
          where: { userId: off.boundUserId, groupId: validatedData.groupId },
          select: { id: true },
        })
        if (boundMembership) {
          toUserId = off.boundUserId
          toOfflineUserId = undefined
        }
      }
    }

    const resolvedFrom = fromUserId || fromOfflineUserId
    const resolvedTo = toUserId || toOfflineUserId
    if (!resolvedFrom || !resolvedTo || resolvedFrom === resolvedTo) {
      return NextResponse.json(
        { error: 'Cannot create settlement from an entity to itself' },
        { status: 400 }
      )
    }

    // Validate settlement date if provided
    let settlementDate = new Date()
    if (validatedData.date) {
      const parsedDate = new Date(validatedData.date)
      if (isNaN(parsedDate.getTime())) {
        return NextResponse.json({ error: 'Invalid settlement date' }, { status: 400 })
      }
      settlementDate = parsedDate
    }

    // Prevent settlements exceeding valid outstanding balances. The balance
    // check and the insert run inside a transaction guarded by a Postgres
    // advisory lock keyed on the group, so concurrent settlement requests
    // can't both pass validation and over-settle a pair.
    const settlement = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`settlement:${validatedData.groupId}`}))`

      const balances = await getGroupMemberBalances(validatedData.groupId, tx)
      const fromBal = balances.find((b) => b.userId === resolvedFrom)
      const toBal = balances.find((b) => b.userId === resolvedTo)

      const payerOwes = fromBal ? Math.max(0, -fromBal.netBalance) : 0
      const receiverOwed = toBal ? Math.max(0, toBal.netBalance) : 0
      const maxAllowed = Math.round(Math.min(payerOwes, receiverOwed) * 100) / 100

      if (maxAllowed <= 0) {
        return NextResponse.json(
          { error: 'There is no outstanding balance for this payer to settle with this recipient' },
          { status: 400 }
        )
      }

      if (Math.round(validatedData.amount * 100) > Math.round(maxAllowed * 100)) {
        return NextResponse.json(
          {
            error: `Settlement amount exceeds the outstanding balance (maximum ${formatCurrency(maxAllowed)})`,
          },
          { status: 400 }
        )
      }

      return tx.settlement.create({
        data: {
          groupId: validatedData.groupId,
          fromUserId: fromUserId || undefined,
          toUserId: toUserId || undefined,
          fromOfflineUserId: fromOfflineUserId || undefined,
          toOfflineUserId: toOfflineUserId || undefined,
          amount: validatedData.amount,
          method: validatedData.method,
          note: validatedData.note,
          date: settlementDate,
        },
        include: {
          fromUser: { select: { id: true, name: true, email: true, image: true } },
          toUser: { select: { id: true, name: true, email: true, image: true } },
          fromOfflineUser: { select: { id: true, name: true } },
          toOfflineUser: { select: { id: true, name: true } },
        },
      })
    })

    if (settlement instanceof NextResponse) return settlement

    const notificationUserIds = [fromUserId, toUserId].filter(
      (id): id is string => Boolean(id) && id !== session.user.id
    )

    if (notificationUserIds.length > 0) {
      const fromName = settlement.fromUser?.name || settlement.fromOfflineUser?.name || 'Someone'
      const toName = settlement.toUser?.name || settlement.toOfflineUser?.name || 'someone'

      await createNotificationsForUsers(notificationUserIds, {
        type: 'SETTLEMENT_RECORDED',
        title: 'Settlement Recorded',
        message: `${fromName} paid ${toName} ${formatCurrency(Number(settlement.amount), groupCurrency)}`,
        metadata: {
          settlementId: settlement.id,
          groupId: validatedData.groupId,
          amount: Number(settlement.amount),
          currency: groupCurrency,
          method: settlement.method,
        },
      })
    }

    return NextResponse.json(settlement, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Invalid input data', details: error.issues },
        { status: 400 }
      )
    }

    console.error('Error creating settlement:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function GET(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const groupId = searchParams.get('groupId')

    if (!groupId) {
      return NextResponse.json({ error: 'groupId is required' }, { status: 400 })
    }

    const groupMember = await prisma.groupMember.findUnique({
      where: {
        userId_groupId: {
          userId: session.user.id,
          groupId,
        },
      },
    })

    if (!groupMember) {
      return NextResponse.json({ error: 'Not a member of this group' }, { status: 403 })
    }

    const settlements = await prisma.settlement.findMany({
      where: { groupId },
      include: {
        fromUser: { select: { id: true, name: true, email: true, image: true } },
        toUser: { select: { id: true, name: true, email: true, image: true } },
        fromOfflineUser: { select: { id: true, name: true, boundUserId: true } },
        toOfflineUser: { select: { id: true, name: true, boundUserId: true } },
      },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    })

    return NextResponse.json(settlements)
  } catch (error) {
    console.error('Error fetching settlements:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
