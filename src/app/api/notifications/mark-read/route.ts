import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { markNotificationsAsRead } from '@/lib/notifications'
import { z } from 'zod'

const markReadSchema = z.object({
  notificationIds: z.array(z.string()).optional(),
})

export async function PATCH(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const validation = markReadSchema.safeParse(body)

    if (!validation.success) {
      return NextResponse.json(
        { error: 'Invalid request data', issues: validation.error.issues },
        { status: 400 }
      )
    }

    const result = await markNotificationsAsRead(session.user.id, validation.data.notificationIds)

    return NextResponse.json({
      message: 'Notifications marked as read',
      count: result.count,
    })
  } catch (error) {
    console.error('Error marking notifications as read:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
