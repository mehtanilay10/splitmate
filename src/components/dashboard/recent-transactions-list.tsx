'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { GroupIcon } from '@/components/group-icon'
import { LocalDate } from '@/components/ui/local-date'
import { DEFAULT_GROUP_ICON } from '@/lib/group-icons'
import { formatCurrency } from '@/lib/utils'
import { ExpenseDetailBlade } from '@/components/expenses/expense-detail-blade'
import { SettlementDetailBlade } from '@/components/settlements/settlement-detail-blade'

export interface RecentTransactionItem {
  id: string
  kind: 'expense' | 'settlement'
  description: string
  subtitle?: string
  method?: string
  amount: number
  currency: string
  date: string
  groupName: string
  groupIconEmoji: string
  groupIconColor: string | null
  payerName: string
  rawPayerName: string
  payerImage: string | null
  userShare: number
}

function getInitials(name: string | null | undefined): string {
  if (!name) return '?'
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
}

export function RecentTransactionsList({ items }: { items: RecentTransactionItem[] }) {
  const router = useRouter()
  const [selectedExpenseId, setSelectedExpenseId] = useState<string | null>(null)
  const [expenseBladeOpen, setExpenseBladeOpen] = useState(false)
  const [selectedSettlementId, setSelectedSettlementId] = useState<string | null>(null)
  const [settlementBladeOpen, setSettlementBladeOpen] = useState(false)

  const handleOpen = (item: RecentTransactionItem) => {
    if (item.kind === 'settlement') {
      setSelectedSettlementId(item.id)
      setSettlementBladeOpen(true)
    } else {
      setSelectedExpenseId(item.id)
      setExpenseBladeOpen(true)
    }
  }

  return (
    <>
      <div className="divide-y divide-border/70">
        {items.map((item) => (
          <button
            key={`${item.kind}-${item.id}`}
            type="button"
            onClick={() => handleOpen(item)}
            className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-surface-raised/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border text-foreground"
                style={{ backgroundColor: item.groupIconColor || undefined }}
              >
                <GroupIcon name={item.groupIconEmoji || DEFAULT_GROUP_ICON} className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-medium text-foreground">{item.description}</p>
                  {item.kind === 'settlement' && (
                    <Badge variant="secondary" className="shrink-0 text-[10px] font-medium">
                      Settlement
                    </Badge>
                  )}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="truncate">{item.groupName}</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <Avatar className="h-4 w-4 border border-border/60">
                      <AvatarImage src={item.payerImage || undefined} />
                      <AvatarFallback className="text-[9px] font-medium">
                        {getInitials(item.rawPayerName)}
                      </AvatarFallback>
                    </Avatar>
                    <span>{item.kind === 'settlement' ? item.subtitle : item.payerName}</span>
                  </span>
                  <span>·</span>
                  <span className="num font-mono">
                    <LocalDate date={item.date} />
                  </span>
                </div>
              </div>
            </div>
            <div className="shrink-0 text-right">
              <p className="num font-mono text-sm font-medium text-foreground">
                {formatCurrency(item.amount, item.currency)}
              </p>
              {item.kind === 'expense' && item.userShare > 0 && (
                <p className="num font-mono text-xs text-muted-foreground">
                  Share {formatCurrency(item.userShare, item.currency)}
                </p>
              )}
              {item.kind === 'settlement' && item.method && (
                <p className="text-xs text-muted-foreground">{item.method}</p>
              )}
            </div>
          </button>
        ))}
      </div>

      <ExpenseDetailBlade
        expenseId={selectedExpenseId}
        open={expenseBladeOpen}
        onOpenChange={setExpenseBladeOpen}
        onExpenseUpdated={() => router.refresh()}
        onExpenseDeleted={() => router.refresh()}
      />

      <SettlementDetailBlade
        settlementId={selectedSettlementId}
        open={settlementBladeOpen}
        onOpenChange={setSettlementBladeOpen}
        onSettlementUpdated={() => router.refresh()}
        onSettlementDeleted={() => router.refresh()}
      />
    </>
  )
}
