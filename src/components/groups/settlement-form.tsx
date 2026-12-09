'use client'

import { useState, useEffect } from 'react'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import {
  Blade,
  BladeBody,
  BladeContent,
  BladeDescription,
  BladeFooter,
  BladeHeader,
  BladeTitle,
} from '@/components/ui/blade'
import { useToast } from '@/hooks/use-toast'
import { ArrowLeftRight, Loader2, Smartphone } from 'lucide-react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { localDateInputToIso, toLocalDateInputValue } from '@/lib/date'
import { buildUpiPayLink } from '@/lib/utils'

function getInitials(name: string | null | undefined, fallback = '?'): string {
  const source = (name || fallback).trim()
  if (!source) return '?'
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}

const settlementSchema = z.object({
  fromUserId: z.string().min(1, 'Please select who paid'),
  toUserId: z.string().min(1, 'Please select who received the payment'),
  amount: z.number().min(0.01, 'Amount must be greater than 0'),
  method: z.enum(['CASH', 'UPI', 'BANK', 'OTHER']),
  date: z.string().min(1, 'Date is required'),
  note: z.string().optional(),
})

interface GroupMember {
  userId: string
  userName: string
  userEmail: string
  userImage?: string | null
  userUpiId?: string | null
}

interface OfflineUser {
  id: string
  name: string
}

interface SettlementFormProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  groupId: string
  groupCurrency?: string
  currentUserId: string
  groupMembers: GroupMember[]
  offlineUsers?: OfflineUser[]
  onSuccess?: () => void
  defaultFromUserId?: string
  defaultToUserId?: string
  defaultAmount?: number
}

export function SettlementForm({
  open,
  onOpenChange,
  groupId,
  groupCurrency = 'INR',
  currentUserId,
  groupMembers,
  offlineUsers = [],
  onSuccess,
  defaultFromUserId,
  defaultToUserId,
  defaultAmount,
}: SettlementFormProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [formData, setFormData] = useState<{
    fromUserId: string
    toUserId: string
    fromOfflineUserId?: string
    toOfflineUserId?: string
    amount: string
    method: 'CASH' | 'UPI' | 'BANK' | 'OTHER'
    date: string
    note: string
  }>(() => ({
    fromUserId: defaultFromUserId || currentUserId,
    toUserId: defaultToUserId || '',
    fromOfflineUserId: undefined,
    toOfflineUserId: undefined,
    amount: defaultAmount ? defaultAmount.toString() : '',
    method: 'CASH',
    date: toLocalDateInputValue(),
    note: '',
  }))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const { toast } = useToast()

  const allMembers = groupMembers

  useEffect(() => {
    if (open) {
      const normalizeId = (id?: string) => {
        if (!id) return ''
        if (id.startsWith('offline:')) return id
        return offlineUsers.some((o) => o.id === id) ? `offline:${id}` : id
      }
      setFormData({
        fromUserId: normalizeId(defaultFromUserId) || currentUserId,
        toUserId: normalizeId(defaultToUserId),
        amount: defaultAmount ? defaultAmount.toString() : '',
        method: 'CASH',
        date: toLocalDateInputValue(),
        note: '',
      })
      setErrors({})
    }
  }, [open, defaultFromUserId, defaultToUserId, defaultAmount, currentUserId, offlineUsers])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setErrors({})

    try {
      const amount = parseFloat(formData.amount)
      const validatedData = settlementSchema.parse({
        ...formData,
        amount,
      })

      const payload: Record<string, unknown> = {
        groupId,
        amount: validatedData.amount,
        method: validatedData.method,
        date: localDateInputToIso(validatedData.date),
        note: validatedData.note,
      }

      if (formData.fromUserId && formData.fromUserId.startsWith('offline:')) {
        payload.fromOfflineUserId = formData.fromUserId.replace('offline:', '')
      } else {
        payload.fromUserId = formData.fromUserId
      }

      if (formData.toUserId && formData.toUserId.startsWith('offline:')) {
        payload.toOfflineUserId = formData.toUserId.replace('offline:', '')
      } else {
        payload.toUserId = formData.toUserId
      }

      const response = await fetch('/api/settlements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to create settlement')
      }

      toast({
        title: 'Settlement recorded',
        description: 'Balances in this group have been updated.',
      })

      setFormData({
        fromUserId: currentUserId,
        toUserId: '',
        amount: '',
        method: 'CASH',
        date: toLocalDateInputValue(),
        note: '',
      })

      onOpenChange(false)
      onSuccess?.()
    } catch (error) {
      if (error instanceof z.ZodError) {
        const fieldErrors: Record<string, string> = {}
        error.issues.forEach((issue) => {
          if (issue.path[0]) {
            fieldErrors[issue.path[0] as string] = issue.message
          }
        })
        setErrors(fieldErrors)
      } else {
        toast({
          title: 'Error',
          description: error instanceof Error ? error.message : 'Failed to record settlement',
          variant: 'destructive',
        })
      }
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Blade open={open} onOpenChange={onOpenChange}>
      <BladeContent size="md" aria-labelledby="record-settlement-blade-title">
        <BladeHeader>
          <div className="flex items-center gap-2 text-xs font-medium text-primary">
            <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clearing Payment</span>
          </div>
          <BladeTitle id="record-settlement-blade-title">Record Settlement</BladeTitle>
          <BladeDescription>
            Log a direct transfer between two participants to offset group balances.
          </BladeDescription>
        </BladeHeader>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <BladeBody className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="settlement-from">Paid by</Label>
                <Select
                  value={formData.fromUserId}
                  onValueChange={(value) =>
                    setFormData({
                      ...formData,
                      fromUserId: value,
                      fromOfflineUserId: undefined,
                    })
                  }
                >
                  <SelectTrigger id="settlement-from">
                    <SelectValue placeholder="Select payer" />
                  </SelectTrigger>
                  <SelectContent>
                    {allMembers.map((member) => (
                      <SelectItem key={member.userId} value={member.userId}>
                        <span className="flex items-center gap-2">
                          <Avatar className="h-5 w-5 shrink-0 border border-border bg-transparent">
                            <AvatarImage src={member.userImage || undefined} />
                            <AvatarFallback className="bg-transparent text-[10px] font-medium text-foreground">
                              {getInitials(member.userName)}
                            </AvatarFallback>
                          </Avatar>
                          <span className="truncate">
                            {member.userName}
                            {member.userId === currentUserId ? ' (You)' : ''}
                          </span>
                        </span>
                      </SelectItem>
                    ))}
                    {offlineUsers.length > 0 && (
                      <div className="px-2 py-1.5 text-xs font-medium text-muted-foreground">
                        Offline members
                      </div>
                    )}
                    {offlineUsers.map((o) => (
                      <SelectItem key={`offline-${o.id}`} value={`offline:${o.id}`}>
                        <span className="flex items-center gap-2">
                          <Avatar className="h-5 w-5 shrink-0 border border-dashed border-border bg-transparent">
                            <AvatarFallback className="bg-transparent text-[10px] font-medium text-muted-foreground">
                              {getInitials(o.name)}
                            </AvatarFallback>
                          </Avatar>
                          <span className="truncate">{o.name} (Offline)</span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {errors.fromUserId && (
                  <p className="text-xs text-destructive" role="alert">
                    {errors.fromUserId}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="settlement-to">Paid to</Label>
                <Select
                  value={formData.toUserId}
                  onValueChange={(value) =>
                    setFormData({
                      ...formData,
                      toUserId: value,
                      toOfflineUserId: undefined,
                    })
                  }
                >
                  <SelectTrigger id="settlement-to">
                    <SelectValue placeholder="Select recipient" />
                  </SelectTrigger>
                  <SelectContent>
                    {allMembers
                      .filter((member) => member.userId !== formData.fromUserId)
                      .map((member) => (
                        <SelectItem key={member.userId} value={member.userId}>
                          <span className="flex items-center gap-2">
                            <Avatar className="h-5 w-5 shrink-0 border border-border bg-transparent">
                              <AvatarImage src={member.userImage || undefined} />
                              <AvatarFallback className="bg-transparent text-[10px] font-medium text-foreground">
                                {getInitials(member.userName)}
                              </AvatarFallback>
                            </Avatar>
                            <span className="truncate">
                              {member.userName}
                              {member.userId === currentUserId ? ' (You)' : ''}
                            </span>
                          </span>
                        </SelectItem>
                      ))}
                    {offlineUsers.length > 0 && (
                      <div className="px-2 py-1.5 text-xs font-medium text-muted-foreground">
                        Offline members
                      </div>
                    )}
                    {offlineUsers
                      .filter((o) => `offline:${o.id}` !== formData.fromUserId)
                      .map((o) => (
                        <SelectItem key={`offline-to-${o.id}`} value={`offline:${o.id}`}>
                          <span className="flex items-center gap-2">
                            <Avatar className="h-5 w-5 shrink-0 border border-dashed border-border bg-transparent">
                              <AvatarFallback className="bg-transparent text-[10px] font-medium text-muted-foreground">
                                {getInitials(o.name)}
                              </AvatarFallback>
                            </Avatar>
                            <span className="truncate">{o.name} (Offline)</span>
                          </span>
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
                {errors.toUserId && (
                  <p className="text-xs text-destructive" role="alert">
                    {errors.toUserId}
                  </p>
                )}
                {(() => {
                  const selectedRecipient = allMembers.find((m) => m.userId === formData.toUserId)
                  const numericAmount = parseFloat(formData.amount)
                  if (
                    groupCurrency !== 'INR' ||
                    formData.fromUserId !== currentUserId ||
                    !selectedRecipient?.userUpiId ||
                    !Number.isFinite(numericAmount) ||
                    numericAmount <= 0
                  ) {
                    return null
                  }
                  const upiHref = buildUpiPayLink({
                    upiId: selectedRecipient.userUpiId,
                    payeeName: selectedRecipient.userName,
                    amount: numericAmount,
                    note: formData.note || 'SplitMate settlement',
                  })
                  return (
                    <div className="pt-1">
                      <Button variant="outline" size="sm" asChild className="h-8 text-xs">
                        <a
                          href={upiHref}
                          onClick={() => setFormData((prev) => ({ ...prev, method: 'UPI' }))}
                        >
                          <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Pay via UPI ({selectedRecipient.userUpiId})</span>
                        </a>
                      </Button>
                    </div>
                  )
                })()}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="settlement-amount">Amount ({groupCurrency})</Label>
                <Input
                  id="settlement-amount"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0.01"
                  placeholder="0.00"
                  className="num font-mono"
                  value={formData.amount}
                  onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                  aria-invalid={Boolean(errors.amount)}
                  required
                />
                {errors.amount && (
                  <p className="text-xs text-destructive" role="alert">
                    {errors.amount}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="settlement-method">Payment method</Label>
                <Select
                  value={formData.method}
                  onValueChange={(value: 'CASH' | 'UPI' | 'BANK' | 'OTHER') =>
                    setFormData({ ...formData, method: value })
                  }
                >
                  <SelectTrigger id="settlement-method">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CASH">Cash</SelectItem>
                    <SelectItem value="UPI">UPI</SelectItem>
                    <SelectItem value="BANK">Bank Transfer</SelectItem>
                    <SelectItem value="OTHER">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="settlement-date">Settlement date</Label>
              <Input
                id="settlement-date"
                type="date"
                value={formData.date}
                onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="settlement-note">Note</Label>
              <Textarea
                id="settlement-note"
                placeholder="Optional reference or transaction ID"
                value={formData.note}
                onChange={(e) => setFormData({ ...formData, note: e.target.value })}
                rows={3}
              />
            </div>
          </BladeBody>

          <BladeFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isLoading}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {isLoading ? 'Recording...' : 'Record Settlement'}
            </Button>
          </BladeFooter>
        </form>
      </BladeContent>
    </Blade>
  )
}
