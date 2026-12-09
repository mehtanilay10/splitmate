'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Blade,
  BladeBody,
  BladeContent,
  BladeDescription,
  BladeFooter,
  BladeHeader,
  BladeTitle,
} from '@/components/ui/blade'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { GroupIcon } from '@/components/group-icon'
import { LocalDate } from '@/components/ui/local-date'
import { DEFAULT_GROUP_ICON } from '@/lib/group-icons'
import { formatCurrency } from '@/lib/utils'
import { EditSettlementDialog } from '@/components/settlements/edit-settlement-dialog'
import { DeleteSettlementDialog } from '@/components/settlements/delete-settlement-dialog'
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  CreditCard,
  Edit,
  Handshake,
  MessageSquare,
  Trash2,
} from 'lucide-react'

interface SettlementDetailData {
  id: string
  amount: number
  currency: string
  method: string
  note?: string | null
  date: string
  currentUserId: string
  fromKey: string
  toKey: string
  group: {
    id: string
    name: string
    currency?: string | null
    iconEmoji?: string | null
    iconColor?: string | null
  }
  fromUser?: {
    id: string
    name: string | null
    email: string
    image?: string | null
  } | null
  toUser?: {
    id: string
    name: string | null
    email: string
    image?: string | null
  } | null
  fromOfflineUser?: {
    id: string
    name: string
    boundUserId?: string | null
  } | null
  toOfflineUser?: {
    id: string
    name: string
    boundUserId?: string | null
  } | null
  parties?: Array<{ key: string; label: string }>
}

interface SettlementDetailBladeProps {
  settlementId: string | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onSettlementUpdated?: () => void
  onSettlementDeleted?: () => void
}

const methodLabels: Record<string, string> = {
  CASH: 'Cash',
  UPI: 'UPI',
  BANK: 'Bank Transfer',
  OTHER: 'Other',
}

function getInitials(name: string | null | undefined): string {
  if (!name) return '?'
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase()
}

export function SettlementDetailBlade({
  settlementId,
  open,
  onOpenChange,
  onSettlementUpdated,
  onSettlementDeleted,
}: SettlementDetailBladeProps) {
  const [settlement, setSettlement] = useState<SettlementDetailData | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  const fetchDetail = useCallback(
    async (signal?: AbortSignal) => {
      if (!settlementId) return
      setLoading(true)
      setError(null)
      try {
        const res = await fetch(`/api/settlements/${settlementId}`, { signal })
        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          throw new Error(data.error || 'Failed to load settlement details')
        }
        const data: SettlementDetailData = await res.json()
        setSettlement(data)
      } catch (err) {
        if ((err as Error).name === 'AbortError') return
        setError(err instanceof Error ? err.message : 'Failed to load settlement details')
      } finally {
        setLoading(false)
      }
    },
    [settlementId]
  )

  useEffect(() => {
    if (!open || !settlementId) {
      setSettlement(null)
      setError(null)
      setLoading(false)
      return
    }
    setSettlement(null)
    setError(null)
    const controller = new AbortController()
    fetchDetail(controller.signal)
    return () => controller.abort()
  }, [open, settlementId, fetchDetail])

  const fromName = settlement
    ? settlement.fromOfflineUser
      ? settlement.fromOfflineUser.name
      : settlement.fromUser?.name || 'Unknown'
    : 'Unknown'
  const toName = settlement
    ? settlement.toOfflineUser
      ? settlement.toOfflineUser.name
      : settlement.toUser?.name || 'Unknown'
    : 'Unknown'

  const fromIsCurrent = Boolean(
    settlement &&
    (settlement.fromUser?.id === settlement.currentUserId ||
      settlement.fromOfflineUser?.boundUserId === settlement.currentUserId)
  )
  const toIsCurrent = Boolean(
    settlement &&
    (settlement.toUser?.id === settlement.currentUserId ||
      settlement.toOfflineUser?.boundUserId === settlement.currentUserId)
  )

  return (
    <Blade open={open} onOpenChange={onOpenChange}>
      <BladeContent size="md" aria-labelledby="settlement-blade-title">
        <BladeHeader>
          <div className="flex items-start gap-3">
            {settlement ? (
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border text-foreground"
                style={{ backgroundColor: settlement.group.iconColor || undefined }}
              >
                <GroupIcon
                  name={settlement.group.iconEmoji || DEFAULT_GROUP_ICON}
                  className="h-5 w-5"
                />
              </div>
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-muted-foreground">
                <Handshake className="h-5 w-5" aria-hidden="true" />
              </div>
            )}
            <div className="min-w-0 flex-1 pr-6">
              <BladeTitle id="settlement-blade-title" className="truncate">
                {settlement ? `Settlement · ${fromName} → ${toName}` : 'Settlement details'}
              </BladeTitle>
              <BladeDescription className="truncate">
                {settlement
                  ? `${settlement.group.name} · ${methodLabels[settlement.method] || settlement.method}`
                  : 'Loading clearing transfer record...'}
              </BladeDescription>
            </div>
          </div>
        </BladeHeader>

        <BladeBody className="space-y-6">
          {loading ? (
            <div className="space-y-5">
              <Skeleton className="h-24 w-full rounded-xl" />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Skeleton className="h-20 w-full rounded-xl" />
                <Skeleton className="h-20 w-full rounded-xl" />
              </div>
              <Skeleton className="h-24 w-full rounded-xl" />
            </div>
          ) : error ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-surface p-8 text-center">
              <AlertCircle className="h-8 w-8 text-destructive" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium text-foreground">{error}</p>
              <Button variant="outline" size="sm" className="mt-4" onClick={() => fetchDetail()}>
                Try again
              </Button>
            </div>
          ) : settlement ? (
            <>
              {/* Amount hero card */}
              <div className="rounded-xl border border-border bg-surface p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Settled amount
                    </p>
                    <p className="num mt-1 font-mono text-3xl font-semibold text-foreground">
                      {formatCurrency(settlement.amount, settlement.currency)}
                    </p>
                  </div>
                  <div className="text-right">
                    <Badge variant="secondary" className="gap-1.5 font-normal">
                      <CreditCard className="h-3 w-3" aria-hidden="true" />
                      {methodLabels[settlement.method] || settlement.method}
                    </Badge>
                    <p className="mt-2 flex items-center justify-end gap-1.5 text-xs text-muted-foreground">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      <LocalDate date={settlement.date} />
                    </p>
                  </div>
                </div>
              </div>

              {/* Payer -> Recipient */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Transfer parties
                </h3>
                <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-[1fr_auto_1fr]">
                  <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3.5">
                    <Avatar className="h-9 w-9 border border-border/60">
                      <AvatarImage src={settlement.fromUser?.image || undefined} />
                      <AvatarFallback className="text-xs font-medium">
                        {getInitials(fromName)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                        Paid by
                      </p>
                      <p className="truncate text-sm font-medium text-foreground">
                        {fromName}
                        {fromIsCurrent ? ' (You)' : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex justify-center text-muted-foreground">
                    <ArrowRight className="h-4 w-4 rotate-90 sm:rotate-0" aria-hidden="true" />
                  </div>

                  <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3.5">
                    <Avatar className="h-9 w-9 border border-border/60">
                      <AvatarImage src={settlement.toUser?.image || undefined} />
                      <AvatarFallback className="text-xs font-medium">
                        {getInitials(toName)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                        Received by
                      </p>
                      <p className="truncate text-sm font-medium text-foreground">
                        {toName}
                        {toIsCurrent ? ' (You)' : ''}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Note */}
              {settlement.note && (
                <div className="space-y-2">
                  <h3 className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                    Note
                  </h3>
                  <div className="rounded-xl border border-border bg-surface p-3.5 text-sm text-foreground">
                    {settlement.note}
                  </div>
                </div>
              )}
            </>
          ) : null}
        </BladeBody>

        {settlement && (
          <BladeFooter>
            <Button variant="outline" size="sm" asChild className="sm:mr-auto">
              <Link href={`/groups/${settlement.group.id}`} onClick={() => onOpenChange(false)}>
                <span>View group</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Button>

            <DeleteSettlementDialog
              settlementId={settlement.id}
              fromUserName={fromName}
              toUserName={toName}
              amount={settlement.amount}
              currency={settlement.currency}
              onSuccess={() => {
                onOpenChange(false)
                onSettlementDeleted?.()
                router.refresh()
              }}
            >
              <Button variant="destructive" size="sm">
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Delete</span>
              </Button>
            </DeleteSettlementDialog>

            <EditSettlementDialog
              settlement={{
                id: settlement.id,
                amount: settlement.amount,
                currency: settlement.currency,
                note: settlement.note || undefined,
                method: settlement.method,
                date: settlement.date,
                fromName,
                toName,
                fromKey: settlement.fromKey,
                toKey: settlement.toKey,
              }}
              parties={settlement.parties}
              onSuccess={() => {
                fetchDetail()
                onSettlementUpdated?.()
                router.refresh()
              }}
            >
              <Button variant="outline" size="sm">
                <Edit className="h-4 w-4" aria-hidden="true" />
                <span>Edit</span>
              </Button>
            </EditSettlementDialog>
          </BladeFooter>
        )}
      </BladeContent>
    </Blade>
  )
}
