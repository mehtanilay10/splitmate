import { NextResponse } from 'next/server'
import { z } from 'zod'
import { Prisma } from '@prisma/client'
import { getServerAuthUser } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { checkDistributedRateLimit, getClientIp } from '@/lib/rate-limit'

const Schema = z.object({ claimCode: z.string().trim().min(1) })

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req)
    const rate = await checkDistributedRateLimit(`offline-claim:${ip}`, 15, 60_000)
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many claim attempts. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
      )
    }

    const user = await getServerAuthUser()
    if (!user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const userRate = await checkDistributedRateLimit(`offline-claim:user:${user.id}`, 15, 60_000)
    if (!userRate.allowed) {
      return NextResponse.json(
        { error: 'Too many claim attempts. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(userRate.retryAfterSeconds) } }
      )
    }

    const body = await req.json()
    const parsed = Schema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid claim code' }, { status: 400 })
    }

    const { claimCode } = parsed.data

    const result = await prisma.$transaction(async (tx) => {
      const claim = await tx.offlineUserClaim.findUnique({
        where: { claimCode },
        include: {
          offlineUser: {
            include: {
              group: { select: { id: true, name: true } },
            },
          },
        },
      })

      if (!claim || !claim.offlineUser) {
        return { status: 404 as const, error: 'Invalid or already used claim code' }
      }

      if (claim.expiresAt && claim.expiresAt < new Date()) {
        return { status: 410 as const, error: 'Claim code has expired' }
      }

      const offline = claim.offlineUser

      if (offline.boundUserId) {
        return { status: 409 as const, error: 'This offline member has already been claimed' }
      }

      // Consume the claim token atomically so it cannot be reused concurrently
      const deletedClaim = await tx.offlineUserClaim.deleteMany({
        where: { id: claim.id, claimCode },
      })
      if (deletedClaim.count !== 1) {
        return { status: 409 as const, error: 'Claim code has already been used' }
      }

      // Atomically bind only if boundUserId is still null (race-condition safe)
      const bound = await tx.offlineUser.updateMany({
        where: { id: offline.id, boundUserId: null },
        data: { boundUserId: user.id },
      })
      if (bound.count !== 1) {
        throw new Error('CONFLICT_ALREADY_BOUND')
      }

      // Ensure claiming user is a member of the group so they can access merged history & balances
      try {
        await tx.groupMember.create({
          data: {
            groupId: offline.groupId,
            userId: user.id,
            role: 'MEMBER',
          },
        })
      } catch (err) {
        if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) {
          throw err
        }
      }

      return {
        status: 200 as const,
        group: offline.group,
        offlineUser: { id: offline.id, name: offline.name },
      }
    })

    if (result.status !== 200) {
      return NextResponse.json({ error: result.error }, { status: result.status })
    }

    return NextResponse.json({
      ok: true,
      group: result.group,
      offlineUser: result.offlineUser,
    })
  } catch (err) {
    if (err instanceof Error && err.message === 'CONFLICT_ALREADY_BOUND') {
      return NextResponse.json(
        { error: 'This offline member has already been claimed' },
        { status: 409 }
      )
    }
    console.error('Error claiming offline user:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
