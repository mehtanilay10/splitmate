import { NextResponse } from 'next/server'
import { z } from 'zod'
import { Prisma } from '@prisma/client'
import { getServerAuthUser } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

const CreateSchema = z.object({
  groupId: z.string().cuid(),
  name: z.string().min(1).max(100),
})

export async function POST(req: Request) {
  const user = await getServerAuthUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json()
  const parsed = CreateSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues }, { status: 400 })

  const { groupId, name } = parsed.data

  // Check membership and admin/owner
  const membership = await prisma.groupMember.findFirst({ where: { groupId, userId: user.id } })
  if (!membership || (membership.role !== 'OWNER' && membership.role !== 'ADMIN')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  // Unique constraint per (groupId, name)
  try {
    const offline = await prisma.offlineUser.create({
      data: { groupId, name: name.trim() },
    })
    return NextResponse.json(offline)
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return NextResponse.json(
        { error: 'An offline member with this name already exists in the group' },
        { status: 409 }
      )
    }
    console.error('Error creating offline user:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
