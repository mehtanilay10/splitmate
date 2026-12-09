'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useFieldArray } from 'react-hook-form'
import { z } from 'zod'
import { BladeBody, BladeFooter } from '@/components/ui/blade'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
import { Checkbox } from '@/components/ui/checkbox'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Loader2, Calculator, ChevronLeft, ChevronRight } from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import { calculateSplit, formatCurrency, EXPENSE_CATEGORIES } from '@/lib/split'
import type { ShareType } from '@/lib/split'
import { localDateInputToIso, toLocalDateInputValue } from '@/lib/date'

function getInitials(name: string | null | undefined, fallback = '?'): string {
  const source = (name || fallback).trim()
  if (!source) return '?'
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}

interface GroupMember {
  id: string
  userId: string
  user: {
    id: string
    name: string | null
    email: string
    image?: string | null
  }
}

interface ExpenseFormProps {
  groupId: string
  groupCurrency?: string
  groupMembers: GroupMember[]
  currentUserId: string
  offlineUsers?: { id: string; name: string; boundUserId?: string | null }[]
}

const expenseFormSchema = z.object({
  description: z.string().min(1, 'Description is required').max(500),
  category: z.string().min(1, 'Category is required'),
  amount: z.number().positive('Amount must be positive'),
  currency: z.string().min(1, 'Currency is required'),
  paidById: z.string().min(1, 'Please select who paid'),
  date: z.string(),
  splitType: z.enum(['EQUAL', 'PERCENTAGE', 'EXACT', 'SHARES']),
  participants: z
    .array(
      z
        .object({
          userId: z.string().optional(),
          offlineUserId: z.string().optional(),
          included: z.boolean(),
          shareValue: z.number().min(0),
        })
        .refine((p) => Boolean((p.userId && !p.offlineUserId) || (p.offlineUserId && !p.userId)), {
          message: 'Exactly one of userId or offlineUserId is required',
        })
    )
    .min(1),
})

type ExpenseFormData = z.infer<typeof expenseFormSchema>

export interface ExpenseFormInitialValues {
  description?: string
  category?: string
  amount?: number
  paidById?: string
  splitType?: 'EQUAL' | 'PERCENTAGE' | 'EXACT' | 'SHARES'
  participants?: Array<{
    userId?: string
    offlineUserId?: string
    shareType: 'EQUAL' | 'PERCENTAGE' | 'EXACT' | 'SHARES'
    shareValue: number
  }>
}

interface ExpenseFormPropsExtended extends ExpenseFormProps {
  initialValues?: ExpenseFormInitialValues
  topContent?: React.ReactNode
  onSuccess?: () => void
  onCancel?: () => void
  embedded?: boolean
}

export function ExpenseForm({
  groupId,
  groupCurrency = 'INR',
  groupMembers,
  currentUserId,
  offlineUsers,
  initialValues,
  topContent,
  onSuccess,
  onCancel,
  embedded = false,
}: ExpenseFormPropsExtended) {
  const resolvedCurrency = groupCurrency || 'INR'
  const unboundOfflineUsers = (offlineUsers || []).filter((o) => !o.boundUserId)
  const hasInitialParticipants = Boolean(initialValues?.participants?.length)
  const initialParticipants = [
    ...groupMembers.map((member) => {
      const match = initialValues?.participants?.find((p) => p.userId === member.userId)
      return {
        userId: member.userId,
        included: hasInitialParticipants ? Boolean(match) : true,
        shareValue: match ? match.shareValue : 1,
      }
    }),
    ...unboundOfflineUsers.map((o) => {
      const match = initialValues?.participants?.find((p) => p.offlineUserId === o.id)
      return {
        offlineUserId: o.id,
        included: hasInitialParticipants ? Boolean(match) : true,
        shareValue: match ? match.shareValue : 1,
      }
    }),
  ]
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [mobileStep, setMobileStep] = useState<1 | 2 | 3>(1)
  const [step2Error, setStep2Error] = useState<string | null>(null)
  const [splitPreview, setSplitPreview] = useState<{
    participants: Array<{
      userId: string
      shareValue: number
      owedAmount: number
    }>
    totalOwed: number
    isValid: boolean
    errors: string[]
  } | null>(null)
  const router = useRouter()
  const { toast } = useToast()

  const form = useForm<ExpenseFormData>({
    resolver: zodResolver(expenseFormSchema),
    defaultValues: {
      description: initialValues?.description ?? '',
      category: initialValues?.category ?? 'General',
      amount: initialValues?.amount ?? 0,
      currency: resolvedCurrency,
      paidById: initialValues?.paidById ?? currentUserId,
      date: toLocalDateInputValue(),
      splitType: initialValues?.splitType ?? 'EQUAL',
      participants: initialParticipants,
    },
  })

  const { fields } = useFieldArray({
    control: form.control,
    name: 'participants',
  })

  const watchedSplitType = form.watch('splitType')
  const watchedParticipants = form.watch('participants')

  // Calculate split preview whenever relevant values change
  useEffect(() => {
    const subscription = form.watch((value) => {
      const { amount, splitType, participants } = value

      if (!amount || !splitType || !participants) {
        setSplitPreview(null)
        return
      }

      const includedParticipants: Array<{
        userId: string
        name: string
        shareType: ShareType
        shareValue: number
      }> = []

      if (participants) {
        for (const p of participants) {
          if (p && p.included && typeof p.shareValue === 'number') {
            if (p.userId) {
              const member = groupMembers.find((m) => m.userId === p.userId)
              includedParticipants.push({
                userId: p.userId,
                name: member?.user.name || 'Unknown',
                shareType: splitType as ShareType,
                shareValue: p.shareValue,
              })
            } else if (p.offlineUserId) {
              const offUser = offlineUsers?.find((o) => o.id === p.offlineUserId)
              includedParticipants.push({
                userId: `offline:${p.offlineUserId}`,
                name: offUser?.name || 'Offline Member',
                shareType: splitType as ShareType,
                shareValue: p.shareValue,
              })
            }
          }
        }
      }

      if (amount > 0 && includedParticipants.length > 0) {
        const result = calculateSplit(amount, includedParticipants, splitType as ShareType)
        setSplitPreview(result)
      } else {
        setSplitPreview(null)
      }
    })

    return () => subscription.unsubscribe()
  }, [groupMembers, offlineUsers, form])

  // Reset share values when split type changes
  useEffect(() => {
    const subscription = form.watch((value, { name }) => {
      if (name === 'splitType') {
        const { splitType, participants } = value

        if (splitType && participants) {
          const updatedParticipants = participants
            .filter((p): p is NonNullable<typeof p> => Boolean(p && (p.userId || p.offlineUserId)))
            .map((p) => ({
              userId: p.userId || undefined,
              offlineUserId: p.offlineUserId || undefined,
              included: p.included ?? true,
              shareValue:
                splitType === 'EQUAL'
                  ? 1
                  : splitType === 'PERCENTAGE'
                    ? 0
                    : splitType === 'SHARES'
                      ? 1
                      : 0,
            }))

          form.setValue('participants', updatedParticipants)
        }
      }
    })

    return () => subscription.unsubscribe()
  }, [form])

  const onSubmit = async (data: ExpenseFormData) => {
    setIsSubmitting(true)

    try {
      const includedParticipants = data.participants.filter((p) => p.included)

      if (includedParticipants.length === 0) {
        toast({
          title: 'Error',
          description: 'At least one participant must be selected.',
          variant: 'destructive',
        })
        return
      }

      // The API accepts `paidById` as either a user id or an offline:<id> value;
      // send it through unchanged so server can store offline payer without requiring bind.
      const payloadPaidById = data.paidById

      const response = await fetch('/api/expenses', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          groupId,
          description: data.description,
          category: data.category,
          amount: data.amount,
          currency: resolvedCurrency,
          paidById: payloadPaidById,
          date: localDateInputToIso(data.date),
          participants: includedParticipants.map((p) => ({
            userId: p.userId || undefined,
            offlineUserId: p.offlineUserId || undefined,
            shareType: data.splitType,
            shareValue: p.shareValue,
          })),
          splitType: data.splitType,
        }),
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || 'Failed to create expense')
      }

      toast({
        title: 'Expense recorded',
        description: `${data.description} added to the group`,
      })

      if (onSuccess) {
        onSuccess()
      } else {
        router.push(`/groups/${groupId}`)
      }
    } catch (error) {
      console.error('Create expense error:', error)
      toast({
        title: 'Error',
        description:
          error instanceof Error ? error.message : 'Failed to create expense. Please try again.',
        variant: 'destructive',
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  const getSplitInputLabel = (splitType: string) => {
    switch (splitType) {
      case 'PERCENTAGE':
        return '%'
      case 'EXACT':
        return 'Amount'
      case 'SHARES':
        return 'Shares'
      default:
        return ''
    }
  }

  const handleCancel = () => {
    if (onCancel) onCancel()
    else if (onSuccess) onSuccess()
    else router.push(`/groups/${groupId}`)
  }

  const mobileStepIndicator = (
    <div className="md:hidden" aria-label="Expense creation steps">
      <div className="mb-2 flex items-center justify-between text-xs font-medium text-muted-foreground">
        <span
          aria-current={mobileStep === 1 ? 'step' : undefined}
          className={mobileStep === 1 ? 'font-medium text-primary' : ''}
        >
          1. Details
        </span>
        <span
          aria-current={mobileStep === 2 ? 'step' : undefined}
          className={mobileStep === 2 ? 'font-medium text-primary' : ''}
        >
          2. Split
        </span>
        <span
          aria-current={mobileStep === 3 ? 'step' : undefined}
          className={mobileStep === 3 ? 'font-medium text-primary' : ''}
        >
          3. Review
        </span>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {[1, 2, 3].map((step) => (
          <div
            key={step}
            className={`h-1.5 rounded-full transition-colors ${
              step <= mobileStep ? 'bg-primary' : 'bg-surface-raised'
            }`}
          />
        ))}
      </div>
    </div>
  )

  const formBody = (
    <>
      {topContent}
      {mobileStepIndicator}
      {/* Basic Information (Step 1 on mobile, always visible on desktop) */}
      <div className={mobileStep === 1 ? 'block space-y-4' : 'hidden space-y-4 md:block'}>
        {/* Row 1: Description & Category */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
          <FormField
            control={form.control}
            name="description"
            render={({ field }) => (
              <FormItem className="sm:col-span-8">
                <FormLabel>Description</FormLabel>
                <FormControl>
                  <Input placeholder="What was this expense for?" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="category"
            render={({ field }) => (
              <FormItem className="sm:col-span-4">
                <FormLabel>Category</FormLabel>
                <Select onValueChange={field.onChange} value={field.value}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Select category" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {EXPENSE_CATEGORIES.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {cat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        {/* Row 2: Amount, Date, and Paid by (currency is locked to the group's) */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
          <FormField
            control={form.control}
            name="amount"
            render={({ field }) => (
              <FormItem className="sm:col-span-3">
                <FormLabel>Amount</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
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
              <FormItem className="sm:col-span-3">
                <FormLabel>Date</FormLabel>
                <FormControl>
                  <Input type="date" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="paidById"
            render={({ field }) => (
              <FormItem className="sm:col-span-6">
                <FormLabel>Paid by</FormLabel>
                <Select onValueChange={field.onChange} value={field.value}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Select member" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {groupMembers.map((member) => {
                      const label = member.user.name || 'Member'
                      return (
                        <SelectItem key={member.userId} value={member.userId}>
                          <span className="flex items-center gap-2">
                            <Avatar className="h-5 w-5 shrink-0 border border-border bg-transparent">
                              <AvatarImage src={member.user.image || undefined} />
                              <AvatarFallback className="bg-transparent text-[10px] font-medium text-foreground">
                                {getInitials(member.user.name)}
                              </AvatarFallback>
                            </Avatar>
                            <span className="truncate">{label}</span>
                          </span>
                        </SelectItem>
                      )
                    })}
                    {unboundOfflineUsers.map((o) => (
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
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      </div>

      {/* Split Configuration (Step 2 on mobile, always visible on desktop) */}
      <div className={mobileStep === 2 ? 'block space-y-4' : 'hidden space-y-4 md:block'}>
        <FormField
          control={form.control}
          name="splitType"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Split Type</FormLabel>
              <Tabs value={field.value} onValueChange={field.onChange}>
                <TabsList className="grid w-full grid-cols-4">
                  <TabsTrigger value="EQUAL">Equal</TabsTrigger>
                  <TabsTrigger value="PERCENTAGE">%</TabsTrigger>
                  <TabsTrigger value="EXACT">Exact</TabsTrigger>
                  <TabsTrigger value="SHARES">Shares</TabsTrigger>
                </TabsList>
              </Tabs>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Participants */}
        <div className="space-y-3">
          <Label>Participants</Label>
          {fields.map((field, index) => {
            const p = watchedParticipants[index]
            const isOffline = !!(p && p.offlineUserId)
            const matchedMember = !isOffline
              ? groupMembers.find((m) => m.userId === p?.userId)
              : undefined
            const matchedOffline = isOffline
              ? offlineUsers?.find((o) => o.id === p?.offlineUserId)
              : undefined
            const name = isOffline
              ? matchedOffline?.name || 'Offline'
              : matchedMember?.user.name || 'Unknown'

            return (
              <div key={field.id} className="flex items-center space-x-3 rounded-lg border p-3">
                <FormField
                  control={form.control}
                  name={`participants.${index}.included`}
                  render={({ field }) => (
                    <FormItem>
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={(checked) => {
                            field.onChange(checked)
                            setStep2Error(null)
                          }}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <div className="flex flex-1 items-center gap-2.5">
                  <Avatar
                    className={`h-7 w-7 shrink-0 border bg-transparent ${
                      isOffline ? 'border-dashed border-border' : 'border-border'
                    }`}
                  >
                    {!isOffline && <AvatarImage src={matchedMember?.user.image || undefined} />}
                    <AvatarFallback className="bg-transparent text-[11px] font-medium text-foreground">
                      {getInitials(
                        isOffline ? matchedOffline?.name : matchedMember?.user.name,
                        isOffline ? 'OF' : '?'
                      )}
                    </AvatarFallback>
                  </Avatar>
                  <span className="font-medium">{name}</span>
                  {isOffline && (
                    <span className="rounded border border-border bg-transparent px-1.5 py-0.5 text-[11px] text-muted-foreground">
                      Offline
                    </span>
                  )}
                </div>
                {watchedSplitType !== 'EQUAL' && watchedParticipants[index]?.included && (
                  <FormField
                    control={form.control}
                    name={`participants.${index}.shareValue`}
                    render={({ field }) => (
                      <FormItem>
                        <FormControl>
                          <div className="flex items-center space-x-2">
                            <Input
                              type="number"
                              step={
                                watchedSplitType === 'PERCENTAGE'
                                  ? '0.01'
                                  : watchedSplitType === 'EXACT'
                                    ? '0.01'
                                    : '1'
                              }
                              min="0"
                              className="w-20"
                              {...field}
                              onChange={(e) => {
                                const nextVal =
                                  watchedSplitType === 'SHARES'
                                    ? Math.max(0, parseInt(e.target.value, 10) || 0)
                                    : parseFloat(e.target.value) || 0
                                field.onChange(nextVal)
                                setStep2Error(null)
                              }}
                            />
                            <span className="text-sm text-muted-foreground">
                              {getSplitInputLabel(watchedSplitType)}
                            </span>
                          </div>
                        </FormControl>
                      </FormItem>
                    )}
                  />
                )}
              </div>
            )
          })}
          {step2Error && (
            <p className="text-xs text-destructive" role="alert">
              {step2Error}
            </p>
          )}
        </div>

        {/* Split Preview (Step 3 on mobile, always visible on desktop) */}
      </div>
      <div className={mobileStep === 3 ? 'block space-y-4' : 'hidden space-y-4 md:block'}>
        {mobileStep === 3 && (
          <div className="space-y-2 rounded-lg border bg-muted/30 p-4 md:hidden">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Description</span>
              <span className="font-medium">{form.watch('description') || '-'}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Category</span>
              <span className="font-medium">{form.watch('category')}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Amount</span>
              <span className="font-semibold">
                {formatCurrency(form.watch('amount') || 0, resolvedCurrency)}
              </span>
            </div>
          </div>
        )}
        {splitPreview && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Calculator className="h-5 w-5" />
                Split Preview
              </CardTitle>
            </CardHeader>
            <CardContent>
              {!splitPreview.isValid ? (
                <div className="space-y-1 text-red-600">
                  {splitPreview.errors.map((error: string, index: number) => (
                    <p key={index} className="text-sm">
                      {error}
                    </p>
                  ))}
                </div>
              ) : (
                <div className="space-y-2">
                  {splitPreview.participants.map(
                    (participant: { userId: string; owedAmount: number }) => {
                      const isOfflineKey = participant.userId.startsWith('offline:')
                      const offId = isOfflineKey ? participant.userId.replace('offline:', '') : null
                      const member = !isOfflineKey
                        ? groupMembers.find((m) => m.userId === participant.userId)
                        : undefined
                      const offUser = offId
                        ? unboundOfflineUsers.find((o) => o.id === offId)
                        : undefined
                      const displayName = offUser
                        ? `${offUser.name} (Offline)`
                        : member?.user.name || 'Unknown'
                      return (
                        <div key={participant.userId} className="flex items-center justify-between">
                          <span>{displayName}</span>
                          <span className="font-medium">
                            {formatCurrency(participant.owedAmount, resolvedCurrency)}
                          </span>
                        </div>
                      )
                    }
                  )}
                  <div className="flex items-center justify-between border-t pt-2 font-semibold">
                    <span>Total</span>
                    <span>{formatCurrency(splitPreview.totalOwed, resolvedCurrency)}</span>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </>
  )

  const actionButtons = (
    <>
      {/* Mobile Step Navigation */}
      <div className="flex w-full gap-3 md:hidden">
        {mobileStep > 1 ? (
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={() => setMobileStep((s) => (s === 3 ? 2 : 1))}
          >
            <ChevronLeft className="mr-1 h-4 w-4" />
            Back
          </Button>
        ) : (
          <Button type="button" variant="outline" className="flex-1" onClick={handleCancel}>
            Cancel
          </Button>
        )}

        {mobileStep < 3 ? (
          <Button
            type="button"
            className="flex-1"
            onClick={async () => {
              if (mobileStep === 1) {
                const ok = await form.trigger([
                  'description',
                  'amount',
                  'currency',
                  'date',
                  'paidById',
                  'category',
                ])
                if (!ok) return
                setStep2Error(null)
                setMobileStep(2)
              } else {
                const vals = form.getValues()
                const included = vals.participants.filter((p) => p.included)
                if (included.length === 0) {
                  setStep2Error('Select at least one participant to continue.')
                  return
                }
                const preview = calculateSplit(
                  vals.amount,
                  included.map((p) => ({
                    userId: p.userId || `offline:${p.offlineUserId || ''}`,
                    name: '',
                    shareType: vals.splitType,
                    shareValue: p.shareValue,
                  })),
                  vals.splitType
                )
                if (!preview.isValid) {
                  setStep2Error(
                    preview.errors[0] || 'Adjust participant shares so the split is valid.'
                  )
                  return
                }
                setStep2Error(null)
                setMobileStep(3)
              }
            }}
          >
            Next
            <ChevronRight className="ml-1 h-4 w-4" />
          </Button>
        ) : (
          <Button
            type="submit"
            disabled={isSubmitting || (splitPreview ? !splitPreview.isValid : false)}
            className="flex-1"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Creating...
              </>
            ) : (
              'Create Expense'
            )}
          </Button>
        )}
      </div>

      {/* Desktop Submit Actions */}
      <div className="hidden items-center justify-end gap-3 md:flex">
        <Button type="button" variant="outline" onClick={handleCancel} disabled={isSubmitting}>
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={isSubmitting || (splitPreview ? !splitPreview.isValid : false)}
        >
          {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          <span>{isSubmitting ? 'Creating...' : 'Create Expense'}</span>
        </Button>
      </div>
    </>
  )

  if (embedded) {
    return (
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="flex min-h-0 flex-1 flex-col">
          <BladeBody className="space-y-6">{formBody}</BladeBody>
          <BladeFooter>{actionButtons}</BladeFooter>
        </form>
      </Form>
    )
  }

  return (
    <div className="mx-auto max-w-4xl">
      <div className="rounded-xl border border-border/80 bg-card/70 p-4 sm:p-6">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <div className="space-y-6">{formBody}</div>
            <div className="border-t border-border/70 pt-5">{actionButtons}</div>
          </form>
        </Form>
      </div>
    </div>
  )
}
