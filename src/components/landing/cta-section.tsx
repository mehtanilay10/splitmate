import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function CtaSection() {
  return (
    <section>
      <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 py-16 sm:flex-row sm:items-center sm:px-6 lg:py-20">
        <div className="max-w-xl space-y-2">
          <h2 className="text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
            Start your first shared expense split
          </h2>
          <p className="text-sm text-muted-foreground sm:text-base">
            Sign in with Google, create a group, and track balances without spreadsheet cleanup.
          </p>
        </div>

        <Button asChild size="lg" className="shrink-0">
          <Link href="/public/auth/signin">
            <span>Sign in with Google</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </section>
  )
}
