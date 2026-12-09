import Link from 'next/link'
import { ArrowRight, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function HeroSection() {
  return (
    <section className="overflow-hidden border-b border-border/70">
      <div className="mx-auto grid min-h-[calc(100dvh-4rem)] max-w-6xl items-center gap-12 px-4 pt-12 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:pt-16">
        <div className="space-y-6 pb-8 lg:col-span-5 lg:pb-16">
          <h1 className="text-4xl font-medium tracking-[-0.03em] text-foreground sm:text-5xl lg:text-[3.5rem] lg:leading-[1.04]">
            Shared bills, reconciled to the cent
          </h1>

          <p className="max-w-lg text-base leading-relaxed text-muted-foreground sm:text-lg">
            Track group expenses across registered and offline participants—by equal, exact,
            percentage, or share splits—then clear balances in the fewest transfers.
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <Button asChild size="lg" className="h-12 px-6">
              <Link href="/public/auth/signin">
                <span>Start splitting expenses</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              </Link>
            </Button>
            <Link
              href="#split-preview"
              className="inline-flex min-h-11 items-center text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              See clearing math
            </Link>
          </div>
        </div>

        <div className="split-enter lg:col-span-7">
          <div className="rounded-t-2xl border border-b-0 border-border bg-card light:shadow-[0_8px_24px_rgba(0,0,0,0.05)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/80 bg-surface/60 px-6 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium text-foreground">Coorg House Trip</p>
                  <span className="rounded border border-border px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                    INR
                  </span>
                </div>
                <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                  3 participants · 1 offline
                </p>
              </div>
              <span className="num inline-flex items-center gap-1.5 rounded-md border border-primary/25 bg-primary/10 px-2.5 py-1 font-mono text-xs font-medium text-primary">
                <Check className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                <span>Reconciled ₹0.00 diff</span>
              </span>
            </div>

            <div className="grid grid-cols-3 gap-px bg-border/80">
              <div className="bg-card px-5 py-4">
                <p className="text-xs text-muted-foreground">Group spend</p>
                <p className="num mt-1.5 font-mono text-lg font-medium text-foreground sm:text-xl">
                  ₹14,400.00
                </p>
              </div>
              <div className="bg-card px-5 py-4">
                <p className="text-xs text-muted-foreground">Your share</p>
                <p className="num mt-1.5 font-mono text-lg font-medium text-foreground sm:text-xl">
                  ₹4,800.00
                </p>
              </div>
              <div className="bg-card px-5 py-4">
                <p className="text-xs text-muted-foreground">To receive</p>
                <p className="num mt-1.5 font-mono text-lg font-medium text-primary sm:text-xl">
                  +₹3,400.00
                </p>
              </div>
            </div>

            <div className="divide-y divide-border/70 border-t border-border/80">
              <div className="flex items-center justify-between gap-4 px-6 py-4 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-foreground">Homestay booking</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Paid by You · Equal split across 3
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="num font-mono font-medium text-foreground">₹8,200.00</p>
                  <p className="num font-mono text-xs text-primary">+₹5,466.67</p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 px-6 py-4 text-sm">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium text-foreground">Fuel and highway tolls</p>
                    <span className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                      Offline: Kabir
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Paid by Meera · Exact shares
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="num font-mono font-medium text-foreground">₹6,200.00</p>
                  <p className="num font-mono text-xs text-destructive">-₹2,066.67</p>
                </div>
              </div>
            </div>

            <div className="border-t border-border/80 bg-surface/60 px-6 py-5">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Simplified clearing</span>
                <span className="num font-mono">2 bills → 1 transfer</span>
              </div>
              <div className="mt-3 flex items-center justify-between rounded-lg border border-border bg-card px-4 py-3 text-sm">
                <span className="flex items-center gap-2 font-medium text-foreground">
                  <span>Kabir</span>
                  <ArrowRight
                    className="h-3.5 w-3.5 text-muted-foreground"
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                  <span>You</span>
                </span>
                <span className="num font-mono font-medium text-primary">₹3,400.00</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
