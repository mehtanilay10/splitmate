import { NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { UPI_ID_REGEX } from '@/lib/utils'

const updateProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Name is required')
    .max(100, 'Name must be less than 100 characters'),
  upiId: z
    .union([
      z.literal(''),
      z.null(),
      z.string().trim().regex(UPI_ID_REGEX, 'Invalid UPI ID format (e.g., name@okaxis)'),
    ])
    .optional(),
})

// GET /api/user/profile - Export all of the user's data as JSON
export async function GET() {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const userId = session.user.id

    const [
      user,
      memberships,
      expensesCreated,
      expensesPaid,
      participants,
      settlementsFrom,
      settlementsTo,
      comments,
      notifications,
      boundOfflineUsers,
    ] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, name: true, email: true, image: true, upiId: true, createdAt: true },
      }),
      prisma.groupMember.findMany({
        where: { userId },
        include: { group: { select: { id: true, name: true, currency: true, createdAt: true } } },
      }),
      prisma.expense.findMany({
        where: { createdById: userId },
        select: {
          id: true,
          description: true,
          category: true,
          amount: true,
          currency: true,
          date: true,
          groupId: true,
          paidById: true,
        },
        orderBy: { date: 'desc' },
      }),
      prisma.expense.findMany({
        where: { paidById: userId },
        select: {
          id: true,
          description: true,
          category: true,
          amount: true,
          currency: true,
          date: true,
          groupId: true,
          createdById: true,
        },
        orderBy: { date: 'desc' },
      }),
      prisma.expenseParticipant.findMany({
        where: { userId },
        select: {
          id: true,
          expenseId: true,
          shareType: true,
          shareValue: true,
          owedAmount: true,
          expense: { select: { description: true, groupId: true, date: true } },
        },
      }),
      prisma.settlement.findMany({
        where: { fromUserId: userId },
        select: {
          id: true,
          groupId: true,
          toUserId: true,
          amount: true,
          method: true,
          note: true,
          date: true,
        },
        orderBy: { date: 'desc' },
      }),
      prisma.settlement.findMany({
        where: { toUserId: userId },
        select: {
          id: true,
          groupId: true,
          fromUserId: true,
          amount: true,
          method: true,
          note: true,
          date: true,
        },
        orderBy: { date: 'desc' },
      }),
      prisma.expenseComment.findMany({
        where: { userId },
        select: { id: true, expenseId: true, content: true, createdAt: true },
      }),
      prisma.notification.findMany({
        where: { userId },
        select: { id: true, type: true, title: true, message: true, isRead: true, createdAt: true },
      }),
      prisma.offlineUser.findMany({
        where: { boundUserId: userId },
        select: { id: true, name: true, groupId: true },
      }),
    ])

    const exportData = {
      exportedAt: new Date().toISOString(),
      profile: user,
      groups: memberships.map((m) => ({
        ...m.group,
        role: m.role,
        joinedAt: m.joinedAt,
      })),
      expensesCreated,
      expensesPaid,
      expenseShares: participants,
      settlementsSent: settlementsFrom,
      settlementsReceived: settlementsTo,
      comments,
      notifications,
      boundOfflineProfiles: boundOfflineUsers,
    }

    return NextResponse.json(exportData, {
      headers: {
        'Content-Disposition': `attachment; filename="splitmate-data-export.json"`,
      },
    })
  } catch (error) {
    console.error('Error exporting user data:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// DELETE /api/user/profile - Delete account (anonymizes PII, retains financial records)
export async function DELETE() {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const userId = session.user.id

    await prisma.$transaction(async (tx) => {
      // Unbind offline profiles so they become standalone again
      await tx.offlineUser.updateMany({
        where: { boundUserId: userId },
        data: { boundUserId: null },
      })

      // Transfer ownership for any groups where this user is OWNER, or clean up solo groups
      const memberships = await tx.groupMember.findMany({
        where: { userId },
        select: { id: true, groupId: true, role: true },
      })

      for (const m of memberships) {
        if (m.role !== 'OWNER') continue

        const successor = await tx.groupMember.findFirst({
          where: { groupId: m.groupId, userId: { not: userId } },
          orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }],
          select: { id: true },
        })

        if (successor) {
          await tx.groupMember.update({
            where: { id: successor.id },
            data: { role: 'OWNER' },
          })
          await tx.groupMember.update({
            where: { id: m.id },
            data: { role: 'MEMBER' },
          })
        } else {
          // Solo group with no other members: remove group and its records cleanly
          await tx.settlement.deleteMany({ where: { groupId: m.groupId } })
          await tx.expense.deleteMany({ where: { groupId: m.groupId } })
          await tx.offlineUser.deleteMany({ where: { groupId: m.groupId } })
          await tx.group.delete({ where: { id: m.groupId } })
        }
      }

      // Remove personal data and push subscriptions that can be deleted outright
      await tx.pushSubscription.deleteMany({ where: { userId } })
      await tx.notification.deleteMany({ where: { userId } })
      await tx.session.deleteMany({ where: { userId } })
      await tx.account.deleteMany({ where: { userId } })

      // Anonymize the user record. Financial rows (expenses, participants,
      // settlements, comments) use onDelete: Restrict and must be retained so
      // group balances stay correct — only the display identity is scrubbed.
      await tx.user.update({
        where: { id: userId },
        data: {
          name: 'Deleted User',
          email: `deleted-${userId}@deleted.invalid`,
          image: null,
          upiId: null,
          emailVerified: null,
        },
      })
    })

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('Error deleting account:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { name, upiId } = updateProfileSchema.parse(body)

    const updateData: { name: string; upiId?: string | null } = { name }
    if (upiId !== undefined) {
      updateData.upiId = upiId === null || upiId === '' ? null : upiId
    }

    const updated = await prisma.user.update({
      where: { id: session.user.id },
      data: updateData,
      select: { id: true, name: true, email: true, image: true, upiId: true },
    })

    return NextResponse.json(updated)
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Invalid input', details: error.issues }, { status: 400 })
    }
    console.error('Error updating profile:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
