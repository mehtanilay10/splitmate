import { prisma } from './prisma'
import { Prisma } from '@prisma/client'
import { sendPushToUsers } from './push'

export type NotificationPayload = {
  type:
    | 'GROUP_INVITE_JOINED'
    | 'EXPENSE_ADDED'
    | 'EXPENSE_UPDATED'
    | 'SETTLEMENT_RECORDED'
    | 'SETTLEMENT_UPDATED'
    | 'COMMENT_ADDED'
  title: string
  message: string
  metadata?: Prisma.InputJsonObject
}

export async function createNotificationsForUsers(userIds: string[], payload: NotificationPayload) {
  try {
    const notifications = userIds.map((userId) => ({
      userId,
      type: payload.type,
      title: payload.title,
      message: payload.message,
      metadata: payload.metadata || {},
    }))

    await prisma.notification.createMany({
      data: notifications,
    })

    // Best-effort Web Push delivery; failures are logged, never thrown
    sendPushToUsers(userIds, {
      title: payload.title,
      body: payload.message,
      url:
        typeof payload.metadata?.groupId === 'string'
          ? `/groups/${payload.metadata.groupId}`
          : '/dashboard',
    }).catch((err) => console.error('Push notification error:', err))

    console.log(`Created ${notifications.length} notifications for ${userIds.length} users`)
  } catch (error) {
    console.error('Error creating notifications:', error)
    throw new Error('Failed to create notifications')
  }
}

export async function getNotificationsForUser(userId: string) {
  try {
    return await prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50, // Limit to latest 50 notifications
    })
  } catch (error) {
    console.error('Error fetching notifications:', error)
    throw new Error('Failed to fetch notifications')
  }
}

export async function markNotificationsAsRead(userId: string, notificationIds?: string[]) {
  try {
    const where = notificationIds
      ? { userId, id: { in: notificationIds } }
      : { userId, isRead: false }

    const result = await prisma.notification.updateMany({
      where,
      data: { isRead: true },
    })

    return result
  } catch (error) {
    console.error('Error marking notifications as read:', error)
    throw new Error('Failed to mark notifications as read')
  }
}

export async function getUnreadNotificationCount(userId: string): Promise<number> {
  try {
    return await prisma.notification.count({
      where: {
        userId,
        isRead: false,
      },
    })
  } catch (error) {
    console.error('Error getting unread count:', error)
    return 0
  }
}
