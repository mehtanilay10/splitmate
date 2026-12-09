import { NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { getGroupMemberBalances } from '@/lib/balances'

const updateMemberRoleSchema = z.object({
  role: z.enum(['OWNER', 'ADMIN', 'MEMBER']),
})

type RouteContext = {
  params: Promise<{ id: string; memberId: string }>
}

// PATCH /api/groups/[id]/members/[memberId] - Update member role or transfer ownership
export async function PATCH(request: Request, context: RouteContext) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { id: groupId, memberId } = await context.params
    const body = await request.json()
    const { role: newRole } = updateMemberRoleSchema.parse(body)

    const members = await prisma.groupMember.findMany({
      where: { groupId },
    })

    const actor = members.find((m) => m.userId === session.user.id)
    if (!actor) {
      return NextResponse.json({ error: 'Group not found' }, { status: 404 })
    }

    const target = members.find((m) => m.id === memberId)
    if (!target) {
      return NextResponse.json({ error: 'Member not found' }, { status: 404 })
    }

    if (actor.role !== 'OWNER' && actor.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    // Only OWNER can promote to OWNER or modify an OWNER/ADMIN
    if (newRole === 'OWNER') {
      if (actor.role !== 'OWNER') {
        return NextResponse.json(
          { error: 'Only the group owner can transfer ownership' },
          { status: 403 }
        )
      }
      if (target.id === actor.id) {
        return NextResponse.json(target)
      }
      const updated = await prisma.$transaction(async (tx) => {
        await tx.groupMember.update({
          where: { id: actor.id },
          data: { role: 'ADMIN' },
        })
        return tx.groupMember.update({
          where: { id: target.id },
          data: { role: 'OWNER' },
          include: {
            user: { select: { id: true, name: true, email: true, image: true } },
          },
        })
      })
      return NextResponse.json(updated)
    }

    if (target.role === 'OWNER') {
      return NextResponse.json(
        { error: 'Transfer ownership before changing the owner role' },
        { status: 400 }
      )
    }

    if (actor.role === 'ADMIN' && target.role === 'ADMIN' && target.id !== actor.id) {
      return NextResponse.json({ error: 'Admins cannot change other admins' }, { status: 403 })
    }

    const updated = await prisma.groupMember.update({
      where: { id: target.id },
      data: { role: newRole },
      include: {
        user: { select: { id: true, name: true, email: true, image: true } },
      },
    })

    return NextResponse.json(updated)
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Invalid input data', details: error.issues },
        { status: 400 }
      )
    }
    console.error('Error updating member role:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// DELETE /api/groups/[id]/members/[memberId] - Remove member or leave group
export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { id: groupId, memberId } = await context.params

    const members = await prisma.groupMember.findMany({
      where: { groupId },
    })

    const actor = members.find((m) => m.userId === session.user.id)
    if (!actor) {
      return NextResponse.json({ error: 'Group not found' }, { status: 404 })
    }

    const target = members.find((m) => m.id === memberId)
    if (!target) {
      return NextResponse.json({ error: 'Member not found' }, { status: 404 })
    }

    const isSelf = target.userId === session.user.id

    if (target.role === 'OWNER') {
      return NextResponse.json(
        { error: 'Group owner cannot be removed. Transfer ownership or delete the group instead.' },
        { status: 400 }
      )
    }

    if (!isSelf) {
      if (actor.role !== 'OWNER' && actor.role !== 'ADMIN') {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
      }
      if (actor.role === 'ADMIN' && target.role === 'ADMIN') {
        return NextResponse.json({ error: 'Admins cannot remove other admins' }, { status: 403 })
      }
    }

    // Ensure removing member does not break unsettled group balances
    const balances = await getGroupMemberBalances(groupId)
    const targetBalance = balances.find((b) => b.userId === target.userId)
    if (targetBalance && Math.abs(targetBalance.netBalance) > 0.01) {
      return NextResponse.json(
        {
          error:
            'Member has an unsettled balance in this group and cannot be removed until settled.',
        },
        { status: 400 }
      )
    }

    await prisma.groupMember.delete({
      where: { id: target.id },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error removing group member:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
