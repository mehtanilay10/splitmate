'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import {
  Blade,
  BladeBody,
  BladeContent,
  BladeDescription,
  BladeFooter,
  BladeHeader,
  BladeTitle,
  BladeTrigger,
} from '@/components/ui/blade'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Loader2, Edit, ArrowRight, CreditCard } from 'lucide-react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { useToast } from '@/hooks/use-toast'
import { localDateInputToIso, toLocalDateInputValue } from '@/lib/date'

function getInitials(name: string | null | undefined): string {
  const source = (name || '?').trim()
  if (!source) return '?'
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}

interface SettlementParty {
  key: string
  label: string
}

interface Settlement {
  id: string
  amount: number
  currency: string
  note?: string
  method: string
  date?: string
  fromName: string
  toName: string
  fromKey?: string
  toKey?: string
}

interface EditSettlementDialogProps {
  settlement: Settlement
  parties?: SettlementParty[]
  onSuccess?: () => void
  children?: React.ReactNode
}

const settlementFormSchema = z
  .object({
    amount: z.number().positive('Amount must be positive'),
    from: z.string().min(1, 'Select who paid'),
    to: z.string().min(1, 'Select who received'),
    note: z.string().max(500, 'Note must be less than 500 characters').optional(),
    method: z.enum(['CASH', 'UPI', 'BANK', 'OTHER']),
    date: z.string().min(1, 'Date is required'),
  })
  .refine((d) => d.from !== d.to, {
    message: 'Payer and recipient must be different',
    path: ['to'],
  })

type SettlementFormData = z.infer<typeof settlementFormSchema>

const methodLabels = {
  CASH: 'Cash',
  UPI: 'UPI',
  BANK: 'Bank Transfer',
  OTHER: 'Other',
}

export function EditSettlementDialog({
  settlement,
  parties,
  onSuccess,
  children,
}: EditSettlementDialogProps) {
  const [open, setOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const { toast } = useToast()
  const router = useRouter()

  const defaultDate = settlement.date
    ? toLocalDateInputValue(settlement.date)
    : toLocalDateInputValue()

  const form = useForm<SettlementFormData>({
    resolver: zodResolver(settlementFormSchema),
    defaultValues: {
      amount: settlement.amount,
      from: settlement.fromKey || '',
      to: settlement.toKey || '',
      note: settlement.note || '',
      method: settlement.method as 'CASH' | 'UPI' | 'BANK' | 'OTHER',
      date: defaultDate,
    },
  })

  useEffect(() => {
    if (!open) return
    form.reset({
      amount: settlement.amount,
      from: settlement.fromKey || '',
      to: settlement.toKey || '',
      note: settlement.note || '',
      method: settlement.method as 'CASH' | 'UPI' | 'BANK' | 'OTHER',
      date: settlement.date ? toLocalDateInputValue(settlement.date) : toLocalDateInputValue(),
    })
  }, [open, settlement, form])

  const fromKey = form.watch('from')
  const toKey = form.watch('to')
  const partiesDirty = fromKey !== (settlement.fromKey || '') || toKey !== (settlement.toKey || '')

  const onSubmit = async (data: SettlementFormData) => {
    setIsLoading(true)
    try {
      const from = data.from.split(':', 2)
      const to = data.to.split(':', 2)
      const response = await fetch(`/api/settlements/${settlement.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: data.amount,
          ...(partiesDirty && {
            ...(from[0] === 'offline' ? { fromOfflineUserId: from[1] } : { fromUserId: from[1] }),
            ...(to[0] === 'offline' ? { toOfflineUserId: to[1] } : { toUserId: to[1] }),
          }),
          note: data.note,
          method: data.method,
          date: localDateInputToIso(data.date),
        }),
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to update settlement')
      }

      toast({
        title: 'Settlement updated',
        description: 'Balances have been recalculated.',
      })

      setOpen(false)
      onSuccess?.()
      router.refresh()
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to update settlement',
        variant: 'destructive',
      })
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Blade open={open} onOpenChange={setOpen}>
      <BladeTrigger asChild>
        {children || (
          <Button variant="outline" size="sm">
            <Edit className="h-4 w-4" aria-hidden="true" />
            <span>Edit Settlement</span>
          </Button>
        )}
      </BladeTrigger>
      <BladeContent size="sm" aria-labelledby="edit-settlement-blade-title">
        <BladeHeader>
          <div className="flex items-center gap-2 text-xs font-medium text-primary">
            <Edit className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Modify Transfer</span>
          </div>
          <BladeTitle id="edit-settlement-blade-title">Edit Settlement</BladeTitle>
          <BladeDescription>
            Update details between {settlement.fromName} and {settlement.toName}.
          </BladeDescription>
        </BladeHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex min-h-0 flex-1 flex-col">
            <BladeBody className="space-y-5">
              {parties && parties.length > 0 ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="from"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Paid by</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select payer" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {parties.map((p) => (
                              <SelectItem key={p.key} value={p.key}>
                                {p.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="to"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Received by</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select recipient" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {parties
                              .filter((p) => p.key !== fromKey)
                              .map((p) => (
                                <SelectItem key={p.key} value={p.key}>
                                  {p.label}
                                </SelectItem>
                              ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface/50 px-3 py-2.5 text-sm">
                  <div className="flex min-w-0 items-center gap-2">
                    <Avatar className="h-6 w-6 shrink-0 border border-border bg-transparent">
                      <AvatarFallback className="bg-transparent text-[10px] font-medium text-foreground">
                        {getInitials(settlement.fromName)}
                      </AvatarFallback>
                    </Avatar>
                    <span className="truncate font-medium text-foreground">
                      {settlement.fromName}
                    </span>
                  </div>
                  <ArrowRight
                    className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <div className="flex min-w-0 items-center gap-2">
                    <Avatar className="h-6 w-6 shrink-0 border border-border bg-transparent">
                      <AvatarFallback className="bg-transparent text-[10px] font-medium text-foreground">
                        {getInitials(settlement.toName)}
                      </AvatarFallback>
                    </Avatar>
                    <span className="truncate font-medium text-foreground">
                      {settlement.toName}
                    </span>
                  </div>
                </div>
              )}

              <FormField
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Amount ({settlement.currency})</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0.01"
                        placeholder="0.00"
                        className="num font-mono"
                        {...field}
                        onChange={(e) => field.onChange(parseFloat(e.target.value) || 0)}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Settlement date</FormLabel>
                    <FormControl>
                      <Input type="date" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="method"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Payment method</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select payment method" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {Object.entries(methodLabels).map(([value, label]) => (
                          <SelectItem key={value} value={value}>
                            <div className="flex items-center gap-2">
                              <CreditCard
                                className="h-4 w-4 text-muted-foreground"
                                aria-hidden="true"
                              />
                              <span>{label}</span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="note"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Note</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="Optional reference note"
                        className="resize-none"
                        rows={3}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </BladeBody>

            <BladeFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                disabled={isLoading}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isLoading}>
                {isLoading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                Update Settlement
              </Button>
            </BladeFooter>
          </form>
        </Form>
      </BladeContent>
    </Blade>
  )
}
