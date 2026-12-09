import { NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

const updateCommentSchema = z.object({
  content: z.string().trim().min(1, 'Comment cannot be empty').max(1000, 'Comment is too long'),
})

type RouteContext = {
  params: Promise<{ expenseId: string; commentId: string }>
}

async function getAuthorizedComment(expenseId: string, commentId: string, userId: string) {
  const comment = await prisma.expenseComment.findUnique({
    where: { id: commentId },
    include: {
      expense: { select: { id: true, groupId: true } },
    },
  })

  if (!comment || comment.expenseId !== expenseId) return null

  const membership = await prisma.groupMember.findFirst({
    where: { groupId: comment.expense.groupId, userId },
  })

  return membership ? comment : null
}

function canModerate(role: string | undefined) {
  return role === 'OWNER' || role === 'ADMIN'
}

// PATCH /api/expenses/[expenseId]/comments/[commentId] - Edit own comment (or moderator)
export async function PATCH(request: Request, context: RouteContext) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { expenseId, commentId } = await context.params
    const userId = session.user.id

    const body = await request.json()
    const validatedData = updateCommentSchema.parse(body)

    const comment = await getAuthorizedComment(expenseId, commentId, userId)
    if (!comment) {
      return NextResponse.json({ error: 'Comment not found' }, { status: 404 })
    }

    const membership = await prisma.groupMember.findFirst({
      where: { groupId: comment.expense.groupId, userId },
      select: { role: true },
    })

    if (comment.userId !== userId && !canModerate(membership?.role)) {
      return NextResponse.json({ error: 'You cannot edit this comment' }, { status: 403 })
    }

    const updated = await prisma.expenseComment.update({
      where: { id: commentId },
      data: { content: validatedData.content },
      include: {
        user: { select: { id: true, name: true, email: true, image: true } },
      },
    })

    return NextResponse.json(updated)
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Invalid input', details: error.issues }, { status: 400 })
    }
    console.error('Error updating comment:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// DELETE /api/expenses/[expenseId]/comments/[commentId] - Delete own comment (or moderator)
export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { expenseId, commentId } = await context.params
    const userId = session.user.id

    const comment = await getAuthorizedComment(expenseId, commentId, userId)
    if (!comment) {
      return NextResponse.json({ error: 'Comment not found' }, { status: 404 })
    }

    const membership = await prisma.groupMember.findFirst({
      where: { groupId: comment.expense.groupId, userId },
      select: { role: true },
    })

    if (comment.userId !== userId && !canModerate(membership?.role)) {
      return NextResponse.json({ error: 'You cannot delete this comment' }, { status: 403 })
    }

    await prisma.expenseComment.delete({ where: { id: commentId } })
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('Error deleting comment:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
