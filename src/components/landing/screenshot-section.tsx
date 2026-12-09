import { ArrowRight } from 'lucide-react'

const sampleEntries = [
  {
    title: 'Monthly grocery run',
    meta: 'Paid by Rohan · Equal across 4 members',
    amount: '₹4,240.00',
    impact: '+₹3,180.00',
    impactPositive: true,
  },
  {
    title: 'Fiber internet and power',
    meta: 'Paid by Dev (Offline) · Exact split',
    amount: '₹2,680.00',
    impact: '-₹670.00',
    impactPositive: false,
  },
  {
    title: 'Water purifier maintenance',
    meta: 'Paid by Priya · Percentage split',
    amount: '₹1,500.00',
    impact: '-₹375.00',
    impactPositive: false,
  },
]

const sampleBalances = [
  { name: 'Rohan', status: 'Gets back', amount: '+₹2,110.00', positive: true },
  { name: 'Dev (Offline)', status: 'Gets back', amount: '+₹470.00', positive: true },
  { name: 'Priya', status: 'Owes', amount: '-₹980.00', positive: false },
  { name: 'Nikhil', status: 'Owes', amount: '-₹1,600.00', positive: false },
]

export function ScreenshotSection() {
  return (
    <section id="split-preview" className="border-b border-border/70 bg-surface/40">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
        <div className="max-w-2xl space-y-2">
          <p className="font-mono text-xs text-primary">Split preview</p>
          <h2 className="text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
            One place for expenses, participant shares, and clearing
          </h2>
          <p className="text-sm text-muted-foreground sm:text-base">
            Every number reconciles back to exact expense shares and logged settlements.
          </p>
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-border bg-card lg:col-span-7">
            <div className="flex items-center justify-between border-b border-border/80 px-5 py-4">
              <div>
                <h3 className="text-sm font-medium text-foreground">Flat 4B · March Expenses</h3>
                <p className="text-xs text-muted-foreground">4 participants · 3 entries shown</p>
              </div>
              <span className="num rounded-md border border-border bg-surface px-2.5 py-1 font-mono text-xs text-muted-foreground">
                Total ₹8,420.00
              </span>
            </div>

            <div className="divide-y divide-border/70">
              {sampleEntries.map((entry) => (
                <div
                  key={entry.title}
                  className="flex items-center justify-between gap-4 px-5 py-4"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{entry.title}</p>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">{entry.meta}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="num font-mono text-sm font-medium text-foreground">
                      {entry.amount}
                    </p>
                    <p
                      className={`num font-mono text-xs ${
                        entry.impactPositive ? 'text-primary' : 'text-destructive'
                      }`}
                    >
                      {entry.impact}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card lg:col-span-5">
            <div className="border-b border-border/80 px-5 py-4">
              <h3 className="text-sm font-medium text-foreground">
                Net Balances &amp; Suggested Transfers
              </h3>
              <p className="text-xs text-muted-foreground">
                3 transactions reduced to 2 direct payouts
              </p>
            </div>

            <div className="divide-y divide-border/70">
              {sampleBalances.map((row) => (
                <div key={row.name} className="flex items-center justify-between px-5 py-3 text-sm">
                  <div>
                    <p className="font-medium text-foreground">{row.name}</p>
                    <p className="text-xs text-muted-foreground">{row.status}</p>
                  </div>
                  <span
                    className={`num font-mono text-sm font-medium ${
                      row.positive ? 'text-primary' : 'text-destructive'
                    }`}
                  >
                    {row.amount}
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-2.5 border-t border-border/80 bg-surface/60 px-5 py-4">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-medium">Simplified transfers</span>
                <span className="num font-mono text-primary">₹0.00 diff</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 text-foreground">
                  Nikhil{' '}
                  <ArrowRight
                    className="h-3 w-3 text-muted-foreground"
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />{' '}
                  Rohan
                </span>
                <span className="num font-mono font-medium text-foreground">₹1,600.00</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 text-foreground">
                  Priya{' '}
                  <ArrowRight
                    className="h-3 w-3 text-muted-foreground"
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />{' '}
                  Dev
                </span>
                <span className="num font-mono font-medium text-foreground">₹470.00</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
