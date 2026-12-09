'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Bell, BellOff, Loader2 } from 'lucide-react'
import { useToast } from '@/hooks/use-toast'

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  const outputArray = new Uint8Array(rawData.length)
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray
}

export function PushNotificationToggle() {
  const [supported, setSupported] = useState(false)
  const [enabled, setEnabled] = useState(false)
  const [busy, setBusy] = useState(false)
  const { toast } = useToast()

  useEffect(() => {
    const check = async () => {
      if (
        typeof window === 'undefined' ||
        !('serviceWorker' in navigator) ||
        !('PushManager' in window) ||
        !('Notification' in window)
      ) {
        return
      }
      setSupported(true)
      try {
        const registration = await navigator.serviceWorker.register('/push-sw.js', {
          scope: '/push/',
        })
        const subscription = await registration.pushManager.getSubscription()
        setEnabled(Boolean(subscription) && Notification.permission === 'granted')
      } catch {
        // Service worker registration can fail in insecure contexts
      }
    }
    check()
  }, [])

  const handleToggle = async () => {
    setBusy(true)
    try {
      const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
      if (!vapidKey) {
        toast({
          title: 'Not configured',
          description: 'Push notifications are not configured on this server.',
          variant: 'destructive',
        })
        return
      }

      const registration = await navigator.serviceWorker.register('/push-sw.js', {
        scope: '/push/',
      })

      if (enabled) {
        const subscription = await registration.pushManager.getSubscription()
        if (subscription) {
          await fetch('/api/push/subscribe', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ endpoint: subscription.endpoint }),
          })
          await subscription.unsubscribe()
        }
        setEnabled(false)
        toast({ title: 'Push notifications disabled' })
        return
      }

      const permission = await Notification.requestPermission()
      if (permission !== 'granted') {
        toast({
          title: 'Permission denied',
          description: 'Enable notifications in your browser settings to receive push alerts.',
          variant: 'destructive',
        })
        return
      }

      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey) as BufferSource,
      })

      const res = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(subscription.toJSON()),
      })
      if (!res.ok) throw new Error('Failed to save subscription')

      setEnabled(true)
      toast({ title: 'Push notifications enabled' })
    } catch (error) {
      console.error('Push subscription error:', error)
      toast({
        title: 'Error',
        description: 'Could not update push notifications. Please try again.',
        variant: 'destructive',
      })
    } finally {
      setBusy(false)
    }
  }

  if (!supported) return null

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <p className="text-sm font-medium">Push notifications</p>
        <p className="text-xs text-muted-foreground">
          Get notified about new expenses and settlements even when the app is closed.
        </p>
      </div>
      <Button variant="outline" size="sm" onClick={handleToggle} disabled={busy}>
        {busy ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        ) : enabled ? (
          <BellOff className="mr-2 h-4 w-4" />
        ) : (
          <Bell className="mr-2 h-4 w-4" />
        )}
        {enabled ? 'Disable' : 'Enable'}
      </Button>
    </div>
  )
}
