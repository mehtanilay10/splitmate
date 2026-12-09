const steps = [
  {
    step: '01',
    title: 'Create a group and share a link',
    description:
      'Sign in with Google, create a group, and copy an invite link or add offline participants directly.',
  },
  {
    step: '02',
    title: 'Log bills with any split rule',
    description:
      'Pick who paid, choose a category, and divide by equal shares, percentages, exact amounts, or weights.',
  },
  {
    step: '03',
    title: 'Clear net balances efficiently',
    description:
      'Review simplified settlement paths, record cash, UPI, or bank transfers, and watch balances update immediately.',
  },
]

export function HowItWorksSection() {
  return (
    <section id="how-it-works" className="border-b border-border/70">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
        <div className="max-w-2xl space-y-2">
          <p className="font-mono text-xs text-primary">Workflow</p>
          <h2 className="text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
            From first receipt to zero balance
          </h2>
        </div>

        <div className="mt-10 grid gap-8 md:grid-cols-3 md:gap-10">
          {steps.map((step) => (
            <div key={step.step} className="border-t border-border pt-6">
              <span className="num font-mono text-xs font-medium text-primary">{step.step}</span>
              <h3 className="mt-3 text-base font-medium text-foreground">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {step.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
