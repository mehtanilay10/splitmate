import { NextResponse } from 'next/server'
import { z } from 'zod'
import { Prisma } from '@prisma/client'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { createNotificationsForUsers } from '@/lib/notifications'
import { getGroupMemberBalances } from '@/lib/balances'
import { formatCurrency } from '@/lib/utils'

type RouteContext = {
  params: Promise<{ id: string }>
}

const updateSettlementSchema = z
  .object({
    amount: z.number().positive('Amount must be positive').max(100000000).optional(),
    note: z.string().max(500, 'Note must be less than 500 characters').optional(),
    method: z.enum(['CASH', 'UPI', 'BANK', 'OTHER']).optional(),
    date: z.string().optional(),
    fromUserId: z.string().cuid().optional(),
    toUserId: z.string().cuid().optional(),
    fromOfflineUserId: z.string().cuid().optional(),
    toOfflineUserId: z.string().cuid().optional(),
  })
  .refine(
    (d) => {
      const partyFields = [d.fromUserId, d.fromOfflineUserId, d.toUserId, d.toOfflineUserId]
      const anyParty = partyFields.some(Boolean)
      if (!anyParty) return true
      const fromOk = Boolean(
        (d.fromUserId && !d.fromOfflineUserId) || (!d.fromUserId && d.fromOfflineUserId)
      )
      const toOk = Boolean((d.toUserId && !d.toOfflineUserId) || (!d.toUserId && d.toOfflineUserId))
      return fromOk && toOk
    },
    { message: 'Provide exactly one from and one to party (userId or offlineUserId each)' }
  )

// GET /api/settlements/[id] - Get settlement details
export async function GET(_request: Request, context: RouteContext) {
  try {
    const session = await auth()

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { id } = await context.params
    const userId = session.user.id

    const settlement = await prisma.settlement.findUnique({
      where: { id },
      include: {
        group: {
          select: {
            id: true,
            name: true,
            currency: true,
            iconEmoji: true,
            iconColor: true,
            members: {
              select: {
                id: true,
                userId: true,
                user: {
                  select: { id: true, name: true, email: true, image: true },
                },
              },
            },
            offlineUsers: {
              where: { boundUserId: null },
              select: { id: true, name: true, boundUserId: true },
            },
          },
        },
        fromUser: {
          select: { id: true, name: true, email: true, image: true },
        },
        toUser: {
          select: { id: true, name: true, email: true, image: true },
        },
        fromOfflineUser: {
          select: { id: true, name: true, boundUserId: true },
        },
        toOfflineUser: {
          select: { id: true, name: true, boundUserId: true },
        },
      },
    })

    if (!settlement) {
      return NextResponse.json({ error: 'Settlement not found' }, { status: 404 })
    }

    const isMember = settlement.group.members.some((m) => m.userId === userId)
    if (!isMember) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 })
    }

    const fromKey = settlement.fromOfflineUser
      ? `offline:${settlement.fromOfflineUser.id}`
      : settlement.fromUser
        ? `user:${settlement.fromUser.id}`
        : ''
    const toKey = settlement.toOfflineUser
      ? `offline:${settlement.toOfflineUser.id}`
      : settlement.toUser
        ? `user:${settlement.toUser.id}`
        : ''

    const parties = [
      ...settlement.group.members.map((m) => ({
        key: `user:${m.userId}`,
        label: m.user.name || 'Member',
      })),
      ...settlement.group.offlineUsers.map((o) => ({
        key: `offline:${o.id}`,
        label: `${o.name} (offline)`,
      })),
    ]

    return NextResponse.json({
      ...settlement,
      amount: Number(settlement.amount),
      currency: settlement.group.currency || 'INR',
      currentUserId: userId,
      fromKey,
      toKey,
      parties,
    })
  } catch (error) {
    console.error('Error fetching settlement:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// PUT /api/settlements/[id] - Update settlement
export async function PUT(request: Request, context: RouteContext) {
  try {
    const session = await auth()

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { id } = await context.params
    const userId = session.user.id

    const currentSettlement = await prisma.settlement.findUnique({
      where: { id },
      include: {
        fromOfflineUser: { select: { id: true, boundUserId: true } },
        toOfflineUser: { select: { id: true, boundUserId: true } },
        group: {
          select: {
            id: true,
            members: {
              where: { userId },
              select: { id: true },
            },
          },
        },
      },
    })

    if (!currentSettlement) {
      return NextResponse.json({ error: 'Settlement not found' }, { status: 404 })
    }

    if (!currentSettlement.group.members.length) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 })
    }

    const body = await request.json()
    const validatedData = updateSettlementSchema.parse(body)

    let parsedDate: Date | undefined
    if (validatedData.date) {
      const d = new Date(validatedData.date)
      if (isNaN(d.getTime())) {
        return NextResponse.json({ error: 'Invalid settlement date' }, { status: 400 })
      }
      parsedDate = d
    }

    // Optional party change: resolve bound offline users and verify memberships
    let newFromUserId = validatedData.fromUserId
    let newToUserId = validatedData.toUserId
    let newFromOfflineUserId = validatedData.fromOfflineUserId
    let newToOfflineUserId = validatedData.toOfflineUserId
    const wantsPartyChange = Boolean(
      newFromUserId || newFromOfflineUserId || newToUserId || newToOfflineUserId
    )

    if (wantsPartyChange) {
      const groupId = currentSettlement.groupId
      let partyError: string | null = null
      const checkUser = async (uid: string, label: string) => {
        const m = await prisma.groupMember.findFirst({
          where: { userId: uid, groupId },
          select: { id: true },
        })
        if (!m) partyError = `${label} is not a member of this group`
      }
      const resolveOffline = async (oid: string, label: string, isFrom: boolean) => {
        const off = await prisma.offlineUser.findUnique({ where: { id: oid } })
        if (!off || off.groupId !== groupId) {
          partyError = `${label} is invalid for this group`
          return
        }
        if (off.boundUserId) {
          const boundMembership = await prisma.groupMember.findFirst({
            where: { userId: off.boundUserId, groupId },
            select: { id: true },
          })
          if (boundMembership) {
            if (isFrom) {
              newFromUserId = off.boundUserId
              newFromOfflineUserId = undefined
            } else {
              newToUserId = off.boundUserId
              newToOfflineUserId = undefined
            }
          }
        }
      }

      if (newFromUserId) await checkUser(newFromUserId, 'Payer')
      if (newToUserId) await checkUser(newToUserId, 'Recipient')
      if (newFromOfflineUserId) await resolveOffline(newFromOfflineUserId, 'Payer', true)
      if (newToOfflineUserId) await resolveOffline(newToOfflineUserId, 'Recipient', false)

      if (partyError) {
        return NextResponse.json({ error: partyError }, { status: 400 })
      }

      const resolvedFrom = newFromUserId || newFromOfflineUserId
      const resolvedTo = newToUserId || newToOfflineUserId
      if (!resolvedFrom || !resolvedTo || resolvedFrom === resolvedTo) {
        return NextResponse.json(
          { error: 'Cannot settle from an entity to itself' },
          { status: 400 }
        )
      }
    }

    const amountToValidate = validatedData.amount ?? Number(currentSettlement.amount)
    const needsBalanceCheck = validatedData.amount !== undefined || wantsPartyChange

    const settlementInclude = {
      group: { select: { id: true, name: true } },
      fromUser: { select: { id: true, name: true, email: true, image: true } },
      toUser: { select: { id: true, name: true, email: true, image: true } },
      fromOfflineUser: { select: { id: true, name: true } },
      toOfflineUser: { select: { id: true, name: true } },
    } satisfies Prisma.SettlementInclude

    type SettlementWithRelations = Prisma.SettlementGetPayload<{
      include: typeof settlementInclude
    }>

    let updatedSettlement: SettlementWithRelations

    if (needsBalanceCheck) {
      // Balance check + update run in a transaction guarded by a per-group
      // advisory lock so concurrent edits can't over-settle a pair.
      const result = await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`settlement:${currentSettlement.groupId}`}))`

        const balances = await getGroupMemberBalances(currentSettlement.groupId, tx)

        // Entity keys for the current (old) parties, with bound-offline resolution
        const oldFromKey =
          currentSettlement.fromUserId ||
          currentSettlement.fromOfflineUser?.boundUserId ||
          currentSettlement.fromOfflineUserId
        const oldToKey =
          currentSettlement.toUserId ||
          currentSettlement.toOfflineUser?.boundUserId ||
          currentSettlement.toOfflineUserId

        // Net-balance adjustments that remove this settlement's current effect,
        // so validation is against the ledger as if it didn't exist.
        const netAdjust = new Map<string, number>()
        const currentAmt = Number(currentSettlement.amount)
        if (oldFromKey) netAdjust.set(oldFromKey, (netAdjust.get(oldFromKey) ?? 0) - currentAmt)
        if (oldToKey) netAdjust.set(oldToKey, (netAdjust.get(oldToKey) ?? 0) + currentAmt)

        const netOf = (key: string | null | undefined) => {
          if (!key) return 0
          const bal = balances.find((b) => b.userId === key)
          return (bal ? bal.netBalance : 0) + (netAdjust.get(key) ?? 0)
        }

        const fromKey = wantsPartyChange ? newFromUserId || newFromOfflineUserId : oldFromKey
        const toKey = wantsPartyChange ? newToUserId || newToOfflineUserId : oldToKey

        const payerOwes = Math.max(0, -netOf(fromKey))
        const receiverOwed = Math.max(0, netOf(toKey))
        const maxAllowed = Math.round(Math.min(payerOwes, receiverOwed) * 100) / 100

        if (maxAllowed <= 0) {
          return NextResponse.json(
            {
              error: 'There is no outstanding balance for this payer to settle with this recipient',
            },
            { status: 400 }
          )
        }
        if (Math.round(amountToValidate * 100) > Math.round(maxAllowed * 100)) {
          return NextResponse.json(
            {
              error: `Settlement amount exceeds the outstanding balance (maximum ${formatCurrency(maxAllowed)})`,
            },
            { status: 400 }
          )
        }

        return tx.settlement.update({
          where: { id },
          data: {
            ...(validatedData.amount !== undefined && { amount: validatedData.amount }),
            ...(validatedData.note !== undefined && { note: validatedData.note }),
            ...(validatedData.method !== undefined && { method: validatedData.method }),
            ...(parsedDate !== undefined && { date: parsedDate }),
            ...(wantsPartyChange && {
              fromUserId: newFromUserId || null,
              toUserId: newToUserId || null,
              fromOfflineUserId: newFromOfflineUserId || null,
              toOfflineUserId: newToOfflineUserId || null,
            }),
          },
          include: settlementInclude,
        })
      })

      if (result instanceof NextResponse) return result
      updatedSettlement = result
    } else {
      updatedSettlement = await prisma.settlement.update({
        where: { id },
        data: {
          ...(validatedData.note !== undefined && { note: validatedData.note }),
          ...(validatedData.method !== undefined && { method: validatedData.method }),
          ...(parsedDate !== undefined && { date: parsedDate }),
        },
        include: settlementInclude,
      })
    }

    const groupMembers = await prisma.groupMember.findMany({
      where: {
        groupId: updatedSettlement.group.id,
        userId: { not: userId },
      },
      select: { userId: true },
    })

    if (groupMembers.length > 0) {
      const fromName =
        updatedSettlement.fromUser?.name || updatedSettlement.fromOfflineUser?.name || 'someone'
      const toName =
        updatedSettlement.toUser?.name || updatedSettlement.toOfflineUser?.name || 'someone'

      await createNotificationsForUsers(
        groupMembers.map((m) => m.userId),
        {
          type: 'SETTLEMENT_UPDATED',
          title: 'Settlement Updated',
          message: `A settlement between ${fromName} and ${toName} was updated`,
          metadata: {
            settlementId: updatedSettlement.id,
            groupId: updatedSettlement.group.id,
            groupName: updatedSettlement.group.name,
            amount: Number(updatedSettlement.amount),
            method: updatedSettlement.method,
          },
        }
      )
    }

    return NextResponse.json(updatedSettlement)
  } catch (error) {
    console.error('Error updating settlement:', error)
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation failed', details: error.issues },
        { status: 400 }
      )
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// DELETE /api/settlements/[id] - Delete settlement
export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const session = await auth()

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { id } = await context.params
    const userId = session.user.id

    const settlement = await prisma.settlement.findUnique({
      where: { id },
      include: {
        group: {
          select: {
            id: true,
            members: {
              where: { userId },
              select: { id: true },
            },
          },
        },
      },
    })

    if (!settlement) {
      return NextResponse.json({ error: 'Settlement not found' }, { status: 404 })
    }

    if (!settlement.group.members.length) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 })
    }

    await prisma.settlement.delete({ where: { id } })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error deleting settlement:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
