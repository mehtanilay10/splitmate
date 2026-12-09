import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { auth } from '@/lib/auth'

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  const { id: groupId } = await context.params
  try {
    const session = await auth()
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const membership = await prisma.groupMember.findFirst({
      where: { userId: session.user.id, groupId },
    })
    if (!membership) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    const offlineUsers = await prisma.offlineUser.findMany({
      where: { groupId },
      include: {
        boundUser: {
          select: { id: true, name: true, email: true, image: true },
        },
      },
    })
    return NextResponse.json(offlineUsers)
  } catch (err) {
    console.error('Error fetching offline users:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
