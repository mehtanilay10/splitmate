import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

const updateGroupSettingsSchema = z.object({
  simplifyDebts: z.boolean(),
})

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { id: groupId } = await params
    const body = await request.json()
    const validatedData = updateGroupSettingsSchema.parse(body)

    // Verify the user is an admin of the group
    const groupMember = await prisma.groupMember.findUnique({
      where: {
        userId_groupId: {
          userId: session.user.id,
          groupId,
        },
      },
    })

    if (!groupMember || (groupMember.role !== 'OWNER' && groupMember.role !== 'ADMIN')) {
      return NextResponse.json(
        { error: 'Only group owners or admins can update settings' },
        { status: 403 }
      )
    }

    // Update the group settings
    const updatedGroup = await prisma.group.update({
      where: { id: groupId },
      data: {
        simplifyDebts: validatedData.simplifyDebts,
      },
      select: {
        id: true,
        name: true,
        simplifyDebts: true,
      },
    })

    return NextResponse.json(updatedGroup)
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        {
          error: 'Invalid input data',
          details: error.issues,
        },
        { status: 400 }
      )
    }

    console.error('Error updating group settings:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
