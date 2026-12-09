import { NextResponse } from 'next/server'
import { z } from 'zod'
import { Prisma } from '@prisma/client'
import { getServerAuthUser } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

const PatchSchema = z.object({ name: z.string().trim().min(1).max(100) })

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getServerAuthUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await context.params
  const body = await req.json()
  const parsed = PatchSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues }, { status: 400 })

  const offline = await prisma.offlineUser.findUnique({ where: { id } })
  if (!offline) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const membership = await prisma.groupMember.findFirst({
    where: { groupId: offline.groupId, userId: user.id },
  })
  if (!membership || (membership.role !== 'OWNER' && membership.role !== 'ADMIN')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  try {
    const updated = await prisma.offlineUser.update({
      where: { id },
      data: { name: parsed.data.name },
    })
    return NextResponse.json(updated)
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return NextResponse.json(
        { error: 'An offline member with this name already exists in the group' },
        { status: 409 }
      )
    }
    console.error('Error renaming offline user:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function DELETE(_req: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getServerAuthUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await context.params
  const offline = await prisma.offlineUser.findUnique({
    where: { id },
    include: {
      participants: { take: 1 },
      expensesPaidAsOffline: { take: 1 },
      settlementsFrom: { take: 1 },
      settlementsTo: { take: 1 },
    },
  })
  if (!offline) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const membership = await prisma.groupMember.findFirst({
    where: { groupId: offline.groupId, userId: user.id },
  })
  if (!membership || (membership.role !== 'OWNER' && membership.role !== 'ADMIN')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  // Prevent deleting offline user with historical financial records
  if (
    offline.participants.length > 0 ||
    offline.expensesPaidAsOffline.length > 0 ||
    offline.settlementsFrom.length > 0 ||
    offline.settlementsTo.length > 0
  ) {
    return NextResponse.json(
      { error: 'Offline user has historical financial records and cannot be deleted' },
      { status: 400 }
    )
  }

  try {
    await prisma.offlineUser.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('Error deleting offline user:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
