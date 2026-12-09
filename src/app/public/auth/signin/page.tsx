import { Metadata } from 'next'
import { Suspense } from 'react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowLeft, ShieldCheck } from 'lucide-react'
import { auth } from '@/lib/auth'
import { GoogleSignInButton } from '@/components/google-signin-button'
import { SplitMateGlyph } from '@/components/brand-mark'

export const metadata: Metadata = {
  title: 'Sign in — SplitMate',
  description: 'Sign in with Google to open your SplitMate groups and expenses',
}

export default async function SignInPage() {
  const session = await auth()
  if (session?.user?.id) {
    redirect('/dashboard')
  }

  return (
    <div className="flex min-h-[calc(100dvh-9rem)] items-center justify-center px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="rounded-xl border border-border bg-card p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-surface-raised">
              <SplitMateGlyph className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-medium tracking-tight text-foreground">
                Sign in to SplitMate
              </h1>
              <p className="text-sm text-muted-foreground">Continue with your Google account</p>
            </div>
          </div>

          <div className="mt-6 space-y-4">
            <Suspense
              fallback={<div className="h-11 w-full rounded-lg border border-border bg-surface" />}
            >
              <GoogleSignInButton className="min-h-11 w-full" />
            </Suspense>

            <div className="flex items-start gap-2.5 rounded-lg border border-border/70 bg-surface p-3.5 text-xs text-muted-foreground">
              <ShieldCheck
                className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <p>
                SplitMate authenticates exclusively with Google OAuth so group invitations and
                offline claim links bind safely to verified accounts.
              </p>
            </div>
          </div>
        </div>

        <div className="text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            <span>Back to overview</span>
          </Link>
        </div>
      </div>
    </div>
  )
}
