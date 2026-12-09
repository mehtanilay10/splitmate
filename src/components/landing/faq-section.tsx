import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'

const faqs = [
  {
    question: 'Do I need to add friends before splitting expenses?',
    answer:
      'No. SplitMate does not maintain a friends graph. Create a group, share an invite link, and anyone who joins the group participates in those splits.',
  },
  {
    question: 'How do offline members and claim links work?',
    answer:
      'Group admins can add offline members by name so they participate in expenses, balances, and settlement suggestions right away. When that person signs in later, a one-time claim link binds and merges their entire history into their verified account.',
  },
  {
    question: 'How does debt simplification calculate transfers?',
    answer:
      'SplitMate aggregates each member’s paid and owed totals, subtracts recorded settlements, and matches remaining debtors with creditors to minimize the total number of payments.',
  },
  {
    question: 'Which split methods are supported?',
    answer:
      'Every expense can be divided equally, by exact rupee amounts, by percentages summing to 100%, or by custom relative shares, across both registered and offline members.',
  },
  {
    question: 'Can SplitMate be installed on mobile?',
    answer:
      'Yes. SplitMate works as a responsive web app and installable PWA while requiring a live connection so group balances and permissions stay accurate.',
  },
]

export function FaqSection() {
  return (
    <section id="faq" className="border-b border-border/70">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:py-20">
        <div className="space-y-2 lg:col-span-4">
          <p className="font-mono text-xs text-primary">Reference</p>
          <h2 className="text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
            Common questions
          </h2>
          <p className="text-sm text-muted-foreground">
            Details on how groups, offline claims, splits, and settlements operate.
          </p>
        </div>

        <div className="lg:col-span-8">
          <Accordion
            type="single"
            collapsible
            className="divide-y divide-border/80 rounded-xl border border-border bg-card px-5"
          >
            {faqs.map((faq, index) => (
              <AccordionItem key={faq.question} value={`item-${index}`} className="border-b-0 py-1">
                <AccordionTrigger className="text-left text-sm font-medium hover:no-underline sm:text-base">
                  {faq.question}
                </AccordionTrigger>
                <AccordionContent className="text-sm leading-relaxed text-muted-foreground">
                  {faq.answer}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </div>
    </section>
  )
}
