import { NextResponse } from 'next/server'
import { z } from 'zod'
import { nanoid } from 'nanoid'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

const generateInviteSchema = z.object({
  expiresInDays: z.number().int().min(1).max(90).optional().default(7),
})

type RouteContext = {
  params: Promise<{ id: string }>
}

// POST /api/groups/[id]/invite - Generate/regenerate an invite link (OWNER/ADMIN only)
export async function POST(request: Request, context: RouteContext) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { id: groupId } = await context.params
    const body = await request.json().catch(() => ({}))
    const { expiresInDays } = generateInviteSchema.parse(body)

    const membership = await prisma.groupMember.findUnique({
      where: {
        userId_groupId: {
          userId: session.user.id,
          groupId,
        },
      },
    })

    if (!membership) {
      return NextResponse.json({ error: 'Group not found' }, { status: 404 })
    }

    if (membership.role !== 'OWNER' && membership.role !== 'ADMIN') {
      return NextResponse.json(
        { error: 'Only group owners or admins can generate invite links' },
        { status: 403 }
      )
    }

    const code = nanoid(10)
    const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000)

    const invite = await prisma.$transaction(async (tx) => {
      await tx.inviteLink.updateMany({
        where: { groupId, revokedAt: null },
        data: { revokedAt: new Date() },
      })

      await tx.group.update({
        where: { id: groupId },
        data: { inviteCode: code },
      })

      return tx.inviteLink.create({
        data: {
          groupId,
          code,
          createdById: session.user.id,
          expiresAt,
        },
      })
    })

    return NextResponse.json({
      id: invite.id,
      code: invite.code,
      expiresAt: invite.expiresAt,
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Invalid input data', details: error.issues },
        { status: 400 }
      )
    }
    console.error('Error generating invite link:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
