import { NextResponse } from 'next/server'
import { z } from 'zod'
import { nanoid } from 'nanoid'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import {
  DEFAULT_GROUP_CURRENCY,
  getRandomGroupIconColor,
  getRandomGroupIconKey,
} from '@/lib/group-icons'

const createGroupSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Group name is required')
    .max(100, 'Group name must be less than 100 characters'),
  description: z
    .string()
    .trim()
    .max(500, 'Description must be less than 500 characters')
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
})

// POST /api/groups - Create a new group
export async function POST(request: Request) {
  try {
    const session = await auth()

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { name, description, currency, iconEmoji, iconColor } = createGroupSchema.parse(body)

    const inviteCode = nanoid(10)

    const group = await prisma.group.create({
      data: {
        name,
        description,
        currency: currency || DEFAULT_GROUP_CURRENCY,
        iconEmoji: iconEmoji || getRandomGroupIconKey(),
        iconColor: iconColor || getRandomGroupIconColor(),
        inviteCode,
        members: {
          create: {
            userId: session.user.id,
            role: 'OWNER',
          },
        },
        inviteLinks: {
          create: {
            code: inviteCode,
            createdById: session.user.id,
            expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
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
        },
        _count: {
          select: { members: true },
        },
      },
    })

    return NextResponse.json(group)
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues }, { status: 400 })
    }

    console.error('Error creating group:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// GET /api/groups - Get user's groups
export async function GET() {
  try {
    const session = await auth()

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const groups = await prisma.group.findMany({
      where: {
        members: {
          some: {
            userId: session.user.id,
          },
        },
      },
      include: {
        _count: {
          select: { members: true },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    })

    return NextResponse.json(groups)
  } catch (error) {
    console.error('Error fetching groups:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
