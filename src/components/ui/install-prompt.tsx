'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Download } from 'lucide-react'

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[]
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed'
    platform: string
  }>
  prompt(): Promise<void>
}

export function InstallAppButton() {
  const [installPromptEvent, setInstallPromptEvent] = useState<BeforeInstallPromptEvent | null>(
    null
  )

  useEffect(() => {
    try {
      if (localStorage.getItem('pwaInstalled') === '1') {
        return
      }
    } catch {
      // Ignore storage errors
    }

    if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) {
      return
    }

    const handleBeforeInstallPrompt = (e: BeforeInstallPromptEvent) => {
      e.preventDefault()
      setInstallPromptEvent(e)
    }

    const handleAppInstalled = () => {
      setInstallPromptEvent(null)
      try {
        localStorage.setItem('pwaInstalled', '1')
      } catch {
        // Ignore storage errors
      }
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt as EventListener)
    window.addEventListener('appinstalled', handleAppInstalled)

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt as EventListener)
      window.removeEventListener('appinstalled', handleAppInstalled)
    }
  }, [])

  const handleInstallClick = async () => {
    if (!installPromptEvent) return

    installPromptEvent.prompt()
    const { outcome } = await installPromptEvent.userChoice

    if (outcome === 'accepted') {
      try {
        localStorage.setItem('pwaInstalled', '1')
      } catch {
        // Ignore storage errors
      }
    }

    setInstallPromptEvent(null)
  }

  if (!installPromptEvent) {
    return null
  }

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={handleInstallClick}
      aria-label="Install app"
      title="Install app"
      className="h-9 w-9 text-muted-foreground hover:text-foreground"
    >
      <Download className="h-4 w-4" aria-hidden="true" />
    </Button>
  )
}
