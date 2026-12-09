import { NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { createNotificationsForUsers } from '@/lib/notifications'

const createCommentSchema = z.object({
  content: z.string().trim().min(1, 'Comment cannot be empty').max(1000, 'Comment is too long'),
})

type RouteContext = {
  params: Promise<{ expenseId: string }>
}

// POST /api/expenses/[expenseId]/comments - Add a comment to an expense
export async function POST(request: Request, context: RouteContext) {
  try {
    const session = await auth()

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { expenseId } = await context.params
    const userId = session.user.id

    const body = await request.json()
    const validatedData = createCommentSchema.parse(body)

    // Check if expense exists and user has access to it (member of the group)
    const expense = await prisma.expense.findUnique({
      where: { id: expenseId },
      include: {
        group: { select: { id: true, name: true } },
        paidByOfflineUser: { select: { boundUserId: true } },
        participants: {
          select: {
            userId: true,
            offlineUser: { select: { boundUserId: true } },
          },
        },
      },
    })

    if (!expense) {
      return NextResponse.json(
        {
          error: 'Expense not found',
        },
        { status: 404 }
      )
    }

    // Check if user is a member of the expense's group
    const groupMembership = await prisma.groupMember.findFirst({
      where: {
        groupId: expense.groupId,
        userId: userId,
      },
    })

    if (!groupMembership) {
      return NextResponse.json(
        {
          error: 'You do not have access to this expense',
        },
        { status: 403 }
      )
    }

    // Create the comment
    const comment = await prisma.expenseComment.create({
      data: {
        expenseId,
        userId,
        content: validatedData.content,
      },
      include: {
        user: {
          select: { id: true, name: true, email: true, image: true },
        },
      },
    })

    // Notify creator, payer, and participants (excluding the commenter)
    const candidateIds = new Set<string>()
    candidateIds.add(expense.createdById)
    if (expense.paidById) candidateIds.add(expense.paidById)
    if (expense.paidByOfflineUser?.boundUserId) {
      candidateIds.add(expense.paidByOfflineUser.boundUserId)
    }
    for (const p of expense.participants) {
      if (p.userId) candidateIds.add(p.userId)
      if (p.offlineUser?.boundUserId) candidateIds.add(p.offlineUser.boundUserId)
    }
    candidateIds.delete(userId)

    if (candidateIds.size > 0) {
      const activeRecipients = await prisma.groupMember.findMany({
        where: {
          groupId: expense.groupId,
          userId: { in: Array.from(candidateIds) },
        },
        select: { userId: true },
      })

      if (activeRecipients.length > 0) {
        const preview =
          validatedData.content.length > 80
            ? `${validatedData.content.slice(0, 77)}...`
            : validatedData.content
        await createNotificationsForUsers(
          activeRecipients.map((r) => r.userId),
          {
            type: 'COMMENT_ADDED',
            title: 'New Comment on Expense',
            message: `${comment.user.name || 'Someone'} commented on "${expense.description}": "${preview}"`,
            metadata: {
              expenseId: expense.id,
              groupId: expense.groupId,
              groupName: expense.group.name,
              commentId: comment.id,
            },
          }
        )
      }
    }

    return NextResponse.json(comment, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Invalid input', details: error.issues }, { status: 400 })
    }

    console.error('Error creating comment:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// GET /api/expenses/[expenseId]/comments - Get comments for an expense
export async function GET(request: Request, context: RouteContext) {
  try {
    const session = await auth()

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { expenseId } = await context.params
    const userId = session.user.id

    // Check if expense exists and user has access to it (member of the group)
    const expense = await prisma.expense.findUnique({
      where: { id: expenseId },
      include: {
        group: { select: { id: true, name: true } },
        paidByOfflineUser: { select: { boundUserId: true } },
        participants: {
          select: {
            userId: true,
            offlineUser: { select: { boundUserId: true } },
          },
        },
      },
    })

    if (!expense) {
      return NextResponse.json(
        {
          error: 'Expense not found',
        },
        { status: 404 }
      )
    }

    // Check if user is a member of the expense's group
    const groupMembership = await prisma.groupMember.findFirst({
      where: {
        groupId: expense.groupId,
        userId: userId,
      },
    })

    if (!groupMembership) {
      return NextResponse.json(
        {
          error: 'You do not have access to this expense',
        },
        { status: 403 }
      )
    }

    // Get comments
    const comments = await prisma.expenseComment.findMany({
      where: { expenseId },
      include: {
        user: {
          select: { id: true, name: true, email: true, image: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    })

    return NextResponse.json(comments)
  } catch (error) {
    console.error('Error fetching comments:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
