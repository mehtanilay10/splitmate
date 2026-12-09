import Link from 'next/link'
import { WifiOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { BrandMark } from '@/components/brand-mark'
import { SiteFooter } from '@/components/layout/site-footer'

export default function OfflinePage() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md space-y-5 rounded-xl border border-border bg-card p-6 sm:p-8">
          <div className="flex items-center justify-between">
            <BrandMark href="/" />
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-muted-foreground">
              <WifiOff className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>

          <div className="space-y-2">
            <h1 className="text-xl font-medium tracking-tight text-foreground">
              Connection unavailable
            </h1>
            <p className="text-sm text-muted-foreground">
              SplitMate loads live group balances, splits, and settlements from the server so
              everyone sees accurate numbers. Reconnect to continue.
            </p>
          </div>

          <Button asChild variant="outline" className="w-full">
            <Link href="/dashboard">Retry connection</Link>
          </Button>
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}
