import { NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { calculateSplit } from '@/lib/split'
import { createNotificationsForUsers } from '@/lib/notifications'

type RouteContext = {
  params: Promise<{ expenseId: string }>
}

const expenseParticipantSchema = z
  .object({
    userId: z.string().optional(),
    offlineUserId: z.string().optional(),
    shareType: z.enum(['EQUAL', 'PERCENTAGE', 'EXACT', 'SHARES']),
    shareValue: z.number().min(0),
  })
  .refine((p) => Boolean((p.userId && !p.offlineUserId) || (p.offlineUserId && !p.userId)), {
    message: 'Exactly one of userId or offlineUserId must be provided',
  })

const updateExpenseSchema = z.object({
  description: z
    .string()
    .trim()
    .min(1, 'Description is required')
    .max(500, 'Description must be less than 500 characters')
    .optional(),
  category: z.string().trim().min(1).max(50).optional(),
  amount: z.number().positive('Amount must be positive').max(100000000).optional(),
  paidById: z.string().min(1).optional(),
  date: z.string().datetime().optional(),
  participants: z
    .array(expenseParticipantSchema)
    .min(1, 'At least one participant is required')
    .optional(),
  splitType: z.enum(['EQUAL', 'PERCENTAGE', 'EXACT', 'SHARES']).optional(),
})

// GET /api/expenses/[expenseId] - Get expense details
export async function GET(_request: Request, context: RouteContext) {
  try {
    const session = await auth()

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { expenseId } = await context.params
    const userId = session.user.id

    const expense = await prisma.expense.findUnique({
      where: { id: expenseId },
      include: {
        group: {
          select: { id: true, name: true, description: true, iconEmoji: true, iconColor: true },
        },
        createdBy: {
          select: { id: true, name: true, email: true, image: true },
        },
        paidBy: {
          select: { id: true, name: true, email: true, image: true },
        },
        paidByOfflineUser: {
          select: { id: true, name: true, boundUserId: true },
        },
        participants: {
          include: {
            user: {
              select: { id: true, name: true, email: true, image: true },
            },
            offlineUser: {
              select: { id: true, name: true, boundUserId: true },
            },
          },
          orderBy: { owedAmount: 'desc' },
        },
        comments: {
          include: {
            user: {
              select: { id: true, name: true, email: true, image: true },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    })

    if (!expense) {
      return NextResponse.json({ error: 'Expense not found' }, { status: 404 })
    }

    const groupMembership = await prisma.groupMember.findFirst({
      where: {
        groupId: expense.groupId,
        userId,
      },
    })

    if (!groupMembership) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 })
    }

    const [groupMembers, offlineUsers] = await Promise.all([
      prisma.groupMember.findMany({
        where: { groupId: expense.groupId },
        include: {
          user: {
            select: { id: true, name: true, email: true, image: true },
          },
        },
      }),
      prisma.offlineUser.findMany({
        where: { groupId: expense.groupId },
        select: { id: true, name: true, boundUserId: true },
      }),
    ])

    const userShare = expense.participants
      .filter((p) => p.userId === userId || p.offlineUser?.boundUserId === userId)
      .reduce((sum, p) => sum + parseFloat(p.owedAmount.toString()), 0)

    const splitType = expense.participants[0]?.shareType || 'EQUAL'

    return NextResponse.json({
      ...expense,
      amount: parseFloat(expense.amount.toString()),
      splitType,
      userShare,
      currentUserId: userId,
      currentUserRole: groupMembership.role,
      participants: expense.participants.map((p) => ({
        ...p,
        shareValue: parseFloat(p.shareValue.toString()),
        owedAmount: parseFloat(p.owedAmount.toString()),
      })),
      groupMembers,
      offlineUsers,
    })
  } catch (error) {
    console.error('Error fetching expense:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// PUT /api/expenses/[expenseId] - Update expense
export async function PUT(request: Request, context: RouteContext) {
  try {
    const session = await auth()

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { expenseId } = await context.params
    const userId = session.user.id

    const currentExpense = await prisma.expense.findUnique({
      where: { id: expenseId },
      include: {
        group: true,
        participants: true,
      },
    })

    if (!currentExpense) {
      return NextResponse.json({ error: 'Expense not found' }, { status: 404 })
    }

    const groupMembership = await prisma.groupMember.findFirst({
      where: {
        groupId: currentExpense.groupId,
        userId,
      },
    })

    if (!groupMembership) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 })
    }

    const body = await request.json()
    const validatedData = updateExpenseSchema.parse(body)

    const updatedExpense = await prisma.$transaction(async (tx) => {
      if (
        validatedData.participants ||
        validatedData.amount !== undefined ||
        validatedData.splitType
      ) {
        const amount =
          validatedData.amount !== undefined
            ? validatedData.amount
            : parseFloat(currentExpense.amount.toString())

        const participants =
          validatedData.participants ||
          currentExpense.participants.map((p) => ({
            userId: p.userId || undefined,
            offlineUserId: p.offlineUserId || undefined,
            shareType: p.shareType,
            shareValue: parseFloat(p.shareValue.toString()),
          }))

        const userIds = participants.filter((p) => p.userId).map((p) => p.userId as string)
        const offlineIds = participants
          .filter((p) => p.offlineUserId)
          .map((p) => p.offlineUserId as string)

        if (
          new Set(userIds).size !== userIds.length ||
          new Set(offlineIds).size !== offlineIds.length
        ) {
          throw new Error('VALIDATION:Duplicate participants are not allowed')
        }

        const memberRows =
          userIds.length > 0
            ? await tx.groupMember.findMany({
                where: { groupId: currentExpense.groupId, userId: { in: userIds } },
                include: { user: { select: { name: true } } },
              })
            : []
        if (memberRows.length !== userIds.length) {
          throw new Error('VALIDATION:All user participants must be members of the group')
        }

        const offlineRows =
          offlineIds.length > 0
            ? await tx.offlineUser.findMany({
                where: { id: { in: offlineIds } },
              })
            : []
        if (
          offlineRows.length !== offlineIds.length ||
          offlineRows.some((o) => o.groupId !== currentExpense.groupId)
        ) {
          throw new Error('VALIDATION:One or more offline participants are invalid for this group')
        }

        const splitType =
          validatedData.splitType || currentExpense.participants[0]?.shareType || 'EQUAL'

        const participantsWithNames = participants.map((p) => {
          if (p.userId) {
            const m = memberRows.find((mm) => mm.userId === p.userId)
            return {
              userId: p.userId,
              name: m?.user.name || 'Unknown',
              shareType: splitType,
              shareValue: p.shareValue,
            }
          } else {
            const off = offlineRows.find((oo) => oo.id === p.offlineUserId)
            return {
              userId: `offline:${p.offlineUserId}`,
              name: off?.name || 'Offline',
              shareType: splitType,
              shareValue: p.shareValue,
            }
          }
        })

        const splitResult = calculateSplit(amount, participantsWithNames, splitType)

        if (!splitResult.isValid) {
          throw new Error(`VALIDATION:Split calculation failed: ${splitResult.errors.join(', ')}`)
        }

        await tx.expenseParticipant.deleteMany({
          where: { expenseId },
        })

        await tx.expenseParticipant.createMany({
          data: splitResult.participants.map((p, idx) => {
            const matching = participants[idx]
            return {
              expenseId,
              userId: matching.userId || null,
              offlineUserId: matching.offlineUserId || null,
              shareType: splitType,
              shareValue: p.shareValue,
              owedAmount: p.owedAmount,
            }
          }),
        })
      }

      const payerPatch: { paidById?: string | null; paidByOfflineUserId?: string | null } = {}
      if (validatedData.paidById) {
        if (validatedData.paidById.startsWith('offline:')) {
          const offId = validatedData.paidById.replace('offline:', '')
          const off = await tx.offlineUser.findUnique({ where: { id: offId } })
          if (!off || off.groupId !== currentExpense.groupId) {
            throw new Error('VALIDATION:Payer offline user is invalid for this group')
          }
          if (off.boundUserId) {
            const boundMembership = await tx.groupMember.findFirst({
              where: { userId: off.boundUserId, groupId: currentExpense.groupId },
              select: { id: true },
            })
            if (boundMembership) {
              payerPatch.paidById = off.boundUserId
              payerPatch.paidByOfflineUserId = null
            } else {
              payerPatch.paidById = null
              payerPatch.paidByOfflineUserId = offId
            }
          } else {
            payerPatch.paidById = null
            payerPatch.paidByOfflineUserId = offId
          }
        } else {
          const m = await tx.groupMember.findFirst({
            where: { userId: validatedData.paidById, groupId: currentExpense.groupId },
          })
          if (!m) {
            throw new Error('VALIDATION:Payer must be a member of the group')
          }
          payerPatch.paidById = validatedData.paidById
          payerPatch.paidByOfflineUserId = null
        }
      }

      return tx.expense.update({
        where: { id: expenseId },
        data: {
          description: validatedData.description,
          category: validatedData.category,
          amount: validatedData.amount,
          ...payerPatch,
          date: validatedData.date ? new Date(validatedData.date) : undefined,
        },
        include: {
          group: {
            select: { id: true, name: true, description: true },
          },
          createdBy: {
            select: { id: true, name: true, email: true, image: true },
          },
          paidBy: {
            select: { id: true, name: true, email: true, image: true },
          },
          paidByOfflineUser: {
            select: { id: true, name: true, boundUserId: true },
          },
          participants: {
            include: {
              user: {
                select: { id: true, name: true, email: true, image: true },
              },
              offlineUser: {
                select: { id: true, name: true, boundUserId: true },
              },
            },
            orderBy: { owedAmount: 'desc' },
          },
        },
      })
    })

    const groupMembers = await prisma.groupMember.findMany({
      where: {
        groupId: updatedExpense.group.id,
        userId: { not: userId },
      },
      select: { userId: true },
    })

    if (groupMembers.length > 0) {
      await createNotificationsForUsers(
        groupMembers.map((m) => m.userId),
        {
          type: 'EXPENSE_UPDATED',
          title: 'Expense Updated',
          message: `${session.user.name || 'Someone'} updated "${updatedExpense.description}"`,
          metadata: {
            expenseId: updatedExpense.id,
            groupId: updatedExpense.group.id,
            groupName: updatedExpense.group.name,
            amount: updatedExpense.amount,
            currency: updatedExpense.currency,
          },
        }
      )
    }

    return NextResponse.json(updatedExpense)
  } catch (error) {
    console.error('Error updating expense:', error)
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation failed', details: error.issues },
        { status: 400 }
      )
    }
    if (error instanceof Error && error.message.startsWith('VALIDATION:')) {
      return NextResponse.json({ error: error.message.replace('VALIDATION:', '') }, { status: 400 })
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// DELETE /api/expenses/[expenseId] - Delete expense
export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const session = await auth()

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { expenseId } = await context.params
    const userId = session.user.id

    const expense = await prisma.expense.findUnique({
      where: { id: expenseId },
      include: {
        group: { select: { id: true } },
      },
    })

    if (!expense) {
      return NextResponse.json({ error: 'Expense not found' }, { status: 404 })
    }

    const groupMembership = await prisma.groupMember.findFirst({
      where: {
        groupId: expense.groupId,
        userId,
      },
    })

    if (!groupMembership) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 })
    }

    await prisma.expense.delete({
      where: { id: expenseId },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error deleting expense:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
