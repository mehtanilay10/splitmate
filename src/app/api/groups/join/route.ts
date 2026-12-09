import { NextResponse } from 'next/server'
import { z } from 'zod'
import { Prisma } from '@prisma/client'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { createNotificationsForUsers } from '@/lib/notifications'
import { checkDistributedRateLimit, getClientIp } from '@/lib/rate-limit'

const joinGroupSchema = z.object({
  inviteCode: z.string().trim().min(1, 'Invite code is required').max(128),
})

// POST /api/groups/join - Join a group via invite code
export async function POST(request: Request) {
  try {
    const ip = getClientIp(request)
    const rate = await checkDistributedRateLimit(`group-join:${ip}`, 20, 60_000)
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many join attempts. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
      )
    }

    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const userRate = await checkDistributedRateLimit(
      `group-join:user:${session.user.id}`,
      20,
      60_000
    )
    if (!userRate.allowed) {
      return NextResponse.json(
        { error: 'Too many join attempts. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(userRate.retryAfterSeconds) } }
      )
    }

    const body = await request.json()
    const { inviteCode } = joinGroupSchema.parse(body)

    // Look up InviteLink first, then fallback to Group.inviteCode for legacy links
    const inviteLink = await prisma.inviteLink.findUnique({
      where: { code: inviteCode },
      include: {
        group: {
          include: {
            members: {
              where: { userId: session.user.id },
            },
          },
        },
      },
    })

    if (inviteLink) {
      if (inviteLink.revokedAt) {
        return NextResponse.json(
          { error: 'This invite link has been revoked. Please request a new invitation.' },
          { status: 410 }
        )
      }
      if (inviteLink.expiresAt && inviteLink.expiresAt < new Date()) {
        return NextResponse.json(
          { error: 'This invite link has expired. Please request a new invitation.' },
          { status: 410 }
        )
      }
    }

    const group =
      inviteLink?.group ??
      (await prisma.group.findUnique({
        where: { inviteCode },
        include: {
          members: {
            where: { userId: session.user.id },
          },
        },
      }))

    if (!group) {
      return NextResponse.json(
        {
          error:
            'Invalid invite code. The group may not exist or the invite link may have expired.',
        },
        { status: 404 }
      )
    }

    // Check if user is already a member
    if (group.members.length > 0) {
      return NextResponse.json({
        alreadyMember: true,
        group: {
          id: group.id,
          name: group.name,
        },
      })
    }

    // Add user as a member (handle duplicate-join race cleanly)
    let newMember
    try {
      newMember = await prisma.groupMember.create({
        data: {
          userId: session.user.id,
          groupId: group.id,
          role: 'MEMBER',
        },
        include: {
          user: {
            select: { id: true, name: true, email: true },
          },
        },
      })
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        return NextResponse.json({
          alreadyMember: true,
          group: {
            id: group.id,
            name: group.name,
          },
        })
      }
      throw err
    }

    // Create notifications for existing group members (excluding the new member)
    const existingMembers = await prisma.groupMember.findMany({
      where: {
        groupId: group.id,
        userId: { not: session.user.id },
      },
      select: { userId: true },
    })

    if (existingMembers.length > 0) {
      await createNotificationsForUsers(
        existingMembers.map((m) => m.userId),
        {
          type: 'GROUP_INVITE_JOINED',
          title: 'New Member Joined',
          message: `${newMember.user.name || 'Someone'} joined "${group.name}"`,
          metadata: {
            groupId: group.id,
            groupName: group.name,
            newUserId: session.user.id,
            newUserName: newMember.user.name,
          },
        }
      )
    }

    return NextResponse.json({
      success: true,
      group: {
        id: group.id,
        name: group.name,
      },
    })
  } catch (error) {
    console.error('Join group error:', error)

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Invalid request data', details: error.issues },
        { status: 400 }
      )
    }

    return NextResponse.json(
      { error: 'An unexpected error occurred. Please try again.' },
      { status: 500 }
    )
  }
}
