import { Calculator, Link2, UserCheck } from 'lucide-react'

const features = [
  {
    icon: Link2,
    title: 'Groups without friend requests',
    description:
      'Create a group for any trip, flat, or shared project and send an expiring invite link. No contact syncing or social graph required.',
  },
  {
    icon: UserCheck,
    title: 'Offline members & claim binding',
    description:
      'Include people without an account in any expense or settlement. Send a one-time claim link later to merge their history automatically.',
  },
  {
    icon: Calculator,
    title: 'Exact-cent splits & fewer transfers',
    description:
      'Divide bills equally, by exact amounts, percentages, or shares with deterministic rounding, then simplify debts into minimal payouts.',
  },
]

export function FeaturesSection() {
  return (
    <section id="features" className="border-b border-border/70 bg-surface/40">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:py-24">
        <div className="space-y-3 lg:col-span-4">
          <p className="font-mono text-xs text-primary">Capabilities</p>
          <h2 className="text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
            Built around how shared expenses work in practice
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Every entry reconciles back to exact participant shares without social feeds or rounding
            drift.
          </p>
        </div>

        <div className="divide-y divide-border/80 rounded-xl border border-border bg-card lg:col-span-8">
          {features.map((feature) => (
            <div key={feature.title} className="flex items-start gap-4 p-6">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-surface">
                <feature.icon
                  className="h-4 w-4 text-primary"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-medium text-foreground">{feature.title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {feature.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
