import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getServerAuthUser } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { nanoid } from 'nanoid'

const Schema = z.object({ offlineUserId: z.string().cuid() })

export async function POST(req: Request) {
  const user = await getServerAuthUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json()
  const parsed = Schema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues }, { status: 400 })

  const { offlineUserId } = parsed.data
  const offline = await prisma.offlineUser.findUnique({ where: { id: offlineUserId } })
  if (!offline) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  if (offline.boundUserId) {
    return NextResponse.json({ error: 'Offline member has already been claimed' }, { status: 409 })
  }

  const membership = await prisma.groupMember.findFirst({
    where: { groupId: offline.groupId, userId: user.id },
  })
  if (!membership || (membership.role !== 'OWNER' && membership.role !== 'ADMIN')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  // Ensure only one active claim per offline user: delete existing
  await prisma.offlineUserClaim.deleteMany({ where: { offlineUserId } })

  const claimCode = nanoid(8)
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
  await prisma.offlineUserClaim.create({ data: { offlineUserId, claimCode, expiresAt } })

  return NextResponse.json({ claimCode, expiresAt })
}
