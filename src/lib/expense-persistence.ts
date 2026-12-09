import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { createNotificationsForUsers } from '@/lib/notifications'
import { prisma } from '@/lib/prisma'
import { calculateSplit } from '@/lib/split'
import { formatCurrency } from '@/lib/utils'

export const expenseParticipantSchema = z
  .object({
    userId: z.string().optional(),
    offlineUserId: z.string().optional(),
    shareType: z.enum(['EQUAL', 'PERCENTAGE', 'EXACT', 'SHARES']),
    shareValue: z.number().min(0),
  })
  .refine((p) => Boolean((p.userId && !p.offlineUserId) || (p.offlineUserId && !p.userId)), {
    message: 'Exactly one of userId or offlineUserId must be provided',
  })

export const createExpenseSchema = z.object({
  groupId: z.string(),
  description: z
    .string()
    .trim()
    .min(1, 'Description is required')
    .max(500, 'Description must be less than 500 characters'),
  category: z.string().trim().min(1).max(50).optional().default('General'),
  amount: z.number().positive('Amount must be positive').max(100000000, 'Amount is too large'),
  currency: z.string().min(1).max(10).optional(),
  paidById: z.string().min(1, 'Payer is required'),
  date: z.string().datetime(),
  participants: z.array(expenseParticipantSchema).min(1, 'At least one participant is required'),
  splitType: z.enum(['EQUAL', 'PERCENTAGE', 'EXACT', 'SHARES']),
})

export type CreateExpenseInput = z.infer<typeof createExpenseSchema>
export type ExpenseParticipantInput = z.infer<typeof expenseParticipantSchema>

export async function resolveAndValidateExpenseParticipants(params: {
  groupId: string
  amount: number
  paidById: string
  participants: ExpenseParticipantInput[]
  splitType: 'EQUAL' | 'PERCENTAGE' | 'EXACT' | 'SHARES'
}) {
  const { groupId, amount, paidById, participants, splitType } = params

  let resolvedPaidById: string | null = null
  let paidByOfflineUserId: string | null = null

  if (paidById.startsWith('offline:')) {
    const offId = paidById.replace('offline:', '')
    const off = await prisma.offlineUser.findUnique({ where: { id: offId } })
    if (!off || off.groupId !== groupId) {
      return {
        ok: false as const,
        status: 400,
        error: 'Payer offline user is invalid for this group',
      }
    }
    if (off.boundUserId) {
      const boundMembership = await prisma.groupMember.findFirst({
        where: { userId: off.boundUserId, groupId },
        select: { id: true },
      })
      if (boundMembership) {
        resolvedPaidById = off.boundUserId
        paidByOfflineUserId = null
      } else {
        resolvedPaidById = null
        paidByOfflineUserId = offId
      }
    } else {
      resolvedPaidById = null
      paidByOfflineUserId = offId
    }
  } else {
    const payerMembership = await prisma.groupMember.findFirst({
      where: { userId: paidById, groupId },
    })

    if (!payerMembership) {
      return { ok: false as const, status: 400, error: 'Payer must be a member of the group' }
    }
    resolvedPaidById = paidById
  }

  const userParticipantIds = participants.filter((p) => p.userId).map((p) => p.userId as string)
  const offlineParticipantIds = participants
    .filter((p) => p.offlineUserId)
    .map((p) => p.offlineUserId as string)

  if (
    new Set(userParticipantIds).size !== userParticipantIds.length ||
    new Set(offlineParticipantIds).size !== offlineParticipantIds.length
  ) {
    return { ok: false as const, status: 400, error: 'Duplicate participants are not allowed' }
  }

  const participantMemberships =
    userParticipantIds.length > 0
      ? await prisma.groupMember.findMany({
          where: { groupId, userId: { in: userParticipantIds } },
          include: { user: { select: { id: true, name: true } } },
        })
      : []

  if (participantMemberships.length !== userParticipantIds.length) {
    return {
      ok: false as const,
      status: 400,
      error: 'All user participants must be members of the group',
    }
  }

  const offlineUsers =
    offlineParticipantIds.length > 0
      ? await prisma.offlineUser.findMany({
          where: { id: { in: offlineParticipantIds } },
        })
      : []

  if (offlineParticipantIds.length > 0) {
    if (offlineUsers.length !== offlineParticipantIds.length) {
      return {
        ok: false as const,
        status: 400,
        error: 'One or more offline participants are invalid',
      }
    }
    const invalid = offlineUsers.find((o) => o.groupId !== groupId)
    if (invalid) {
      return {
        ok: false as const,
        status: 400,
        error: 'Offline participant does not belong to the group',
      }
    }
  }

  const offlineById = new Map(offlineUsers.map((o) => [o.id, o]))
  const participantsWithNames = participants.map((p) => {
    if (p.userId) {
      const m = participantMemberships.find((mm) => mm.userId === p.userId)
      return {
        userId: p.userId,
        name: m?.user.name || 'Unknown',
        shareType: p.shareType,
        shareValue: p.shareValue,
      }
    }
    const offline = p.offlineUserId ? offlineById.get(p.offlineUserId) : undefined
    return {
      userId: `offline:${p.offlineUserId}`,
      name: offline?.name || 'Unknown',
      shareType: p.shareType,
      shareValue: p.shareValue,
    }
  })

  const splitResult = calculateSplit(amount, participantsWithNames, splitType)

  if (!splitResult.isValid) {
    return {
      ok: false as const,
      status: 400,
      error: 'Invalid split calculation',
      details: splitResult.errors,
    }
  }

  return {
    ok: true as const,
    resolvedPaidById,
    paidByOfflineUserId,
    splitResult,
  }
}

export async function createValidatedExpense(params: {
  userId: string
  input: CreateExpenseInput
}) {
  const { userId, input } = params
  const { groupId, description, category, amount, paidById, date, participants, splitType } = input

  const membership = await prisma.groupMember.findUnique({
    where: {
      userId_groupId: {
        userId,
        groupId,
      },
    },
    include: {
      group: {
        select: { currency: true },
      },
    },
  })

  if (!membership) {
    return { ok: false as const, status: 403, error: 'You are not a member of this group' }
  }

  const currency = membership.group.currency || 'INR'

  const resolved = await resolveAndValidateExpenseParticipants({
    groupId,
    amount,
    paidById,
    participants,
    splitType,
  })

  if (!resolved.ok) {
    return {
      ok: false as const,
      status: resolved.status,
      error: resolved.error,
      details: resolved.details,
    }
  }

  const { resolvedPaidById, paidByOfflineUserId, splitResult } = resolved

  const expense = await prisma.$transaction(async (tx) => {
    const newExpense = await tx.expense.create({
      data: {
        groupId,
        createdById: userId,
        description,
        category,
        amount,
        currency,
        paidById: resolvedPaidById,
        paidByOfflineUserId,
        date: new Date(date),
      },
      include: {
        createdBy: {
          select: { id: true, name: true, email: true },
        },
        paidBy: {
          select: { id: true, name: true, email: true },
        },
        group: {
          select: { id: true, name: true, iconEmoji: true, iconColor: true },
        },
      },
    })

    const expenseParticipants = await Promise.all(
      splitResult.participants.map((p, idx) => {
        const matching = participants[idx]
        const data: Prisma.ExpenseParticipantUncheckedCreateInput = {
          expenseId: newExpense.id,
          shareType:
            (matching?.shareType as 'EQUAL' | 'PERCENTAGE' | 'EXACT' | 'SHARES') || 'EQUAL',
          shareValue: p.shareValue,
          owedAmount: p.owedAmount,
        }

        if (matching?.userId) data.userId = matching.userId
        if (matching?.offlineUserId) data.offlineUserId = matching.offlineUserId

        return tx.expenseParticipant.create({
          data,
          include: {
            user: { select: { id: true, name: true, email: true } },
            offlineUser: { select: { id: true, name: true, boundUserId: true } },
          },
        })
      })
    )

    return {
      ...newExpense,
      participants: expenseParticipants,
    }
  })

  const groupMembers = await prisma.groupMember.findMany({
    where: {
      groupId,
      userId: { not: userId },
    },
    select: { userId: true },
  })

  if (groupMembers.length > 0) {
    await createNotificationsForUsers(
      groupMembers.map((m) => m.userId),
      {
        type: 'EXPENSE_ADDED',
        title: 'New Expense Added',
        message: `${expense.createdBy.name || 'Someone'} added "${description}" for ${formatCurrency(amount, currency)}`,
        metadata: {
          expenseId: expense.id,
          groupId,
          groupName: expense.group.name,
          amount,
          currency,
        },
      }
    )
  }

  return { ok: true as const, expense }
}
