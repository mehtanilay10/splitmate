'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import {
  Blade,
  BladeBody,
  BladeContent,
  BladeDescription,
  BladeHeader,
  BladeTitle,
  BladeTrigger,
} from '@/components/ui/blade'
import { Bell, Check, Inbox } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDistanceToNow } from 'date-fns'
import { cn } from '@/lib/utils'

type Notification = {
  id: string
  type: string
  title: string
  message: string
  isRead: boolean
  createdAt: string
  metadata: Record<string, unknown>
}

export function NotificationBell({ initialUnreadCount = 0 }: { initialUnreadCount?: number }) {
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [unreadCount, setUnreadCount] = useState(initialUnreadCount)
  const [isOpen, setIsOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const router = useRouter()

  useEffect(() => {
    setUnreadCount(initialUnreadCount)
  }, [initialUnreadCount])

  const fetchUnreadCount = useCallback(async (stopPolling?: () => void) => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
    try {
      const response = await fetch('/api/notifications?count=true')
      if (response.status === 401) {
        stopPolling?.()
        return
      }
      if (response.ok) {
        const data = await response.json()
        setUnreadCount(data.unreadCount)
      }
    } catch (error) {
      console.error('Error fetching unread count:', error)
    }
  }, [])

  const fetchNotifications = async () => {
    if (isLoading) return

    setIsLoading(true)
    try {
      const response = await fetch('/api/notifications')
      if (response.ok) {
        const data = await response.json()
        setNotifications(data)
      }
    } catch (error) {
      console.error('Error fetching notifications:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const markAsRead = async (notificationIds?: string[]) => {
    try {
      const response = await fetch('/api/notifications/mark-read', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ notificationIds }),
      })

      if (response.ok) {
        setNotifications((prev) =>
          prev.map((notification) =>
            notificationIds
              ? notificationIds.includes(notification.id)
                ? { ...notification, isRead: true }
                : notification
              : { ...notification, isRead: true }
          )
        )

        if (notificationIds) {
          setUnreadCount((prev) =>
            Math.max(
              0,
              prev -
                notificationIds.filter((id) => notifications.find((n) => n.id === id && !n.isRead))
                  .length
            )
          )
        } else {
          setUnreadCount(0)
        }
      }
    } catch (error) {
      console.error('Error marking notifications as read:', error)
    }
  }

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null
    let stopped = false

    const clearTimer = () => {
      if (interval) {
        clearInterval(interval)
        interval = null
      }
    }

    const stopPolling = () => {
      stopped = true
      clearTimer()
    }

    const startPolling = () => {
      if (stopped || interval || document.visibilityState === 'hidden') return
      interval = setInterval(() => fetchUnreadCount(stopPolling), 30000)
    }

    startPolling()

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        fetchUnreadCount(stopPolling)
        startPolling()
      } else {
        clearTimer()
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      stopPolling()
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [fetchUnreadCount])

  const handleNotificationClick = (notification: Notification) => {
    if (!notification.isRead) {
      markAsRead([notification.id])
    }
    if (typeof notification.metadata?.groupId === 'string') {
      setIsOpen(false)
      router.push(`/groups/${notification.metadata.groupId}`)
    }
  }

  const handleOpenChange = (open: boolean) => {
    setIsOpen(open)
    if (open) {
      fetchNotifications()
    }
  }

  const formatNotificationType = (type: string) => {
    switch (type) {
      case 'GROUP_INVITE_JOINED':
        return 'Group'
      case 'EXPENSE_ADDED':
      case 'EXPENSE_UPDATED':
        return 'Expense'
      case 'SETTLEMENT_RECORDED':
      case 'SETTLEMENT_UPDATED':
        return 'Settlement'
      case 'COMMENT_ADDED':
        return 'Comment'
      default:
        return 'Activity'
    }
  }

  return (
    <Blade open={isOpen} onOpenChange={handleOpenChange}>
      <BladeTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
        >
          <Bell className="h-4 w-4" aria-hidden="true" />
          {unreadCount > 0 && (
            <span className="absolute right-2 top-2 flex h-2 w-2 rounded-full bg-primary" />
          )}
        </Button>
      </BladeTrigger>
      <BladeContent size="sm" aria-labelledby="notifications-blade-title">
        <BladeHeader>
          <div className="flex items-center justify-between gap-2">
            <div>
              <BladeTitle id="notifications-blade-title">Activity</BladeTitle>
              <BladeDescription>
                {unreadCount > 0
                  ? `${unreadCount} unread expense update${unreadCount === 1 ? '' : 's'}`
                  : 'Recent updates across your groups'}
              </BladeDescription>
            </div>
            {unreadCount > 0 && (
              <Button variant="outline" size="sm" onClick={() => markAsRead()} className="shrink-0">
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Mark all read</span>
              </Button>
            )}
          </div>
        </BladeHeader>

        <BladeBody className="divide-y divide-border/70 p-0 sm:p-0">
          {isLoading ? (
            <div className="divide-y divide-border/70">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="space-y-2 px-5 py-4 sm:px-6">
                  <div className="flex items-center justify-between">
                    <Skeleton className="h-3 w-16" />
                    <Skeleton className="h-3 w-20" />
                  </div>
                  <Skeleton className="h-4 w-44" />
                  <Skeleton className="h-3 w-64" />
                </div>
              ))}
            </div>
          ) : notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-surface text-muted-foreground">
                <Inbox className="h-4 w-4" aria-hidden="true" />
              </div>
              <p className="mt-3 text-sm font-medium text-foreground">No recent activity</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Expense edits, settlements, and member joins appear here.
              </p>
            </div>
          ) : (
            notifications.map((notification) => (
              <button
                key={notification.id}
                type="button"
                onClick={() => handleNotificationClick(notification)}
                className={cn(
                  'w-full px-5 py-4 text-left transition-colors hover:bg-surface-raised/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-6',
                  !notification.isRead && 'bg-primary/5'
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    {!notification.isRead && (
                      <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
                    )}
                    {formatNotificationType(notification.type)}
                  </span>
                  <span className="num font-mono text-[11px] text-muted-foreground">
                    {formatDistanceToNow(new Date(notification.createdAt), {
                      addSuffix: true,
                    })}
                  </span>
                </div>
                <p className="mt-1 text-sm font-medium text-foreground">{notification.title}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{notification.message}</p>
              </button>
            ))
          )}
        </BladeBody>
      </BladeContent>
    </Blade>
  )
}
