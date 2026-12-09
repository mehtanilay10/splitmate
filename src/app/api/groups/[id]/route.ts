import { NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

const updateGroupSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Group name is required')
    .max(100, 'Group name must be less than 100 characters')
    .optional(),
  description: z
    .string()
    .trim()
    .max(500, 'Description must be less than 500 characters')
    .nullable()
    .optional(),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, 'Currency must be a 3-letter ISO code')
    .optional(),
  iconEmoji: z.string().trim().min(1).max(16).optional(),
  iconColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Icon color must be a hex color like #10b981')
    .optional(),
  simplifyDebts: z.boolean().optional(),
})

// GET /api/groups/[id] - Get group details
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await auth()

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { id } = await params

    const group = await prisma.group.findFirst({
      where: {
        id,
        members: {
          some: {
            userId: session.user.id,
          },
        },
      },
      include: {
        members: {
          include: {
            user: {
              select: { id: true, name: true, email: true, image: true },
            },
          },
          orderBy: [
            { role: 'asc' }, // OWNER, ADMIN, MEMBER
            { joinedAt: 'asc' },
          ],
        },
        _count: {
          select: { members: true },
        },
      },
    })

    if (!group) {
      return NextResponse.json({ error: 'Group not found' }, { status: 404 })
    }

    return NextResponse.json(group)
  } catch (error) {
    console.error('Error fetching group:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// PATCH /api/groups/[id] - Edit group details (OWNER or ADMIN)
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { id } = await params
    const body = await request.json()
    const parsed = updateGroupSchema.parse(body)

    if (
      parsed.name === undefined &&
      parsed.description === undefined &&
      parsed.currency === undefined &&
      parsed.iconEmoji === undefined &&
      parsed.iconColor === undefined &&
      parsed.simplifyDebts === undefined
    ) {
      return NextResponse.json({ error: 'No fields to update' }, { status: 400 })
    }

    const membership = await prisma.groupMember.findUnique({
      where: {
        userId_groupId: {
          userId: session.user.id,
          groupId: id,
        },
      },
    })

    if (!membership) {
      return NextResponse.json({ error: 'Group not found' }, { status: 404 })
    }

    if (membership.role !== 'OWNER' && membership.role !== 'ADMIN') {
      return NextResponse.json(
        { error: 'Only group owners or admins can edit this group' },
        { status: 403 }
      )
    }

    const updated = await prisma.$transaction(async (tx) => {
      const nextGroup = await tx.group.update({
        where: { id },
        data: {
          ...(parsed.name !== undefined && { name: parsed.name }),
          ...(parsed.description !== undefined && { description: parsed.description }),
          ...(parsed.currency !== undefined && { currency: parsed.currency }),
          ...(parsed.iconEmoji !== undefined && { iconEmoji: parsed.iconEmoji }),
          ...(parsed.iconColor !== undefined && { iconColor: parsed.iconColor }),
          ...(parsed.simplifyDebts !== undefined && { simplifyDebts: parsed.simplifyDebts }),
        },
        select: {
          id: true,
          name: true,
          description: true,
          currency: true,
          iconEmoji: true,
          iconColor: true,
          simplifyDebts: true,
          updatedAt: true,
        },
      })

      if (parsed.currency !== undefined) {
        await tx.expense.updateMany({
          where: { groupId: id },
          data: { currency: parsed.currency },
        })
      }

      return nextGroup
    })

    return NextResponse.json(updated)
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Invalid input data', details: error.issues },
        { status: 400 }
      )
    }
    console.error('Error updating group:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// DELETE /api/groups/[id] - Delete group (OWNER only; or ADMIN if legacy group has no OWNER)
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { id } = await params

    const members = await prisma.groupMember.findMany({
      where: { groupId: id },
      select: { userId: true, role: true },
    })

    const currentMembership = members.find((m) => m.userId === session.user.id)
    if (!currentMembership) {
      return NextResponse.json({ error: 'Group not found' }, { status: 404 })
    }

    const hasOwner = members.some((m) => m.role === 'OWNER')
    const canDelete =
      currentMembership.role === 'OWNER' || (!hasOwner && currentMembership.role === 'ADMIN')

    if (!canDelete) {
      return NextResponse.json(
        { error: 'Only the group owner can delete this group' },
        { status: 403 }
      )
    }

    await prisma.$transaction(async (tx) => {
      await tx.settlement.deleteMany({ where: { groupId: id } })
      await tx.expense.deleteMany({ where: { groupId: id } })
      await tx.offlineUser.deleteMany({ where: { groupId: id } })
      await tx.group.delete({ where: { id } })
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error deleting group:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
