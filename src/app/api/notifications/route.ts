import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { getNotificationsForUser, getUnreadNotificationCount } from '@/lib/notifications'

export async function GET(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const countOnly = searchParams.get('count') === 'true'

    if (countOnly) {
      const unreadCount = await getUnreadNotificationCount(session.user.id)
      return NextResponse.json({ unreadCount })
    }

    const notifications = await getNotificationsForUser(session.user.id)
    return NextResponse.json(notifications)
  } catch (error) {
    console.error('Error fetching notifications:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
