import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { checkDistributedRateLimit, getClientIp } from '@/lib/rate-limit'

export async function GET(req: Request) {
  try {
    const ip = getClientIp(req)
    const rate = await checkDistributedRateLimit(`claim-info:${ip}`, 30, 60_000)
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many requests. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
      )
    }

    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const userRate = await checkDistributedRateLimit(
      `claim-info:user:${session.user.id}`,
      30,
      60_000
    )
    if (!userRate.allowed) {
      return NextResponse.json(
        { error: 'Too many requests. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(userRate.retryAfterSeconds) } }
      )
    }

    const url = new URL(req.url)
    const code = url.searchParams.get('claimCode')?.trim()
    if (!code) {
      return NextResponse.json({ error: 'claimCode required' }, { status: 400 })
    }

    const claim = await prisma.offlineUserClaim.findUnique({
      where: { claimCode: code },
      select: {
        expiresAt: true,
        offlineUser: {
          select: {
            id: true,
            name: true,
            boundUserId: true,
            group: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
    })

    if (!claim) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }

    if (claim.expiresAt && claim.expiresAt < new Date()) {
      return NextResponse.json({ error: 'Claim code expired' }, { status: 410 })
    }

    return NextResponse.json({
      offlineUser: {
        id: claim.offlineUser.id,
        name: claim.offlineUser.name,
        isBound: Boolean(claim.offlineUser.boundUserId),
      },
      group: claim.offlineUser.group,
    })
  } catch (error) {
    console.error('Error fetching claim info:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
