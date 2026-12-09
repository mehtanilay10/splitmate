'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { AlertCircle, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('Root route error boundary caught:', error)
  }, [error])

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center px-6 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-destructive/30 bg-destructive/10 text-destructive">
        <AlertCircle className="h-5 w-5" aria-hidden="true" />
      </div>
      <h1 className="mt-4 text-lg font-medium text-foreground">Unexpected application error</h1>
      <p className="mt-1.5 text-sm text-muted-foreground">
        An unexpected error occurred while rendering this page. You can retry or return home.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Button onClick={reset} size="sm">
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Try again</span>
        </Button>
        <Button variant="outline" size="sm" asChild>
          <Link href="/">Back to home</Link>
        </Button>
      </div>
    </div>
  )
}
