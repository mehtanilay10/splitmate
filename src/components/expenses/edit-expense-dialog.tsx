'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useFieldArray } from 'react-hook-form'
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
import { Badge } from '@/components/ui/badge'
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
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Loader2, Edit } from 'lucide-react'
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

interface ExpenseParticipant {
  id: string
  userId?: string | null
  offlineUserId?: string | null
  shareType: string
  shareValue: number
  owedAmount: number
  user?: {
    id: string
    name: string | null
    email: string
  } | null
  offlineUser?: {
    id: string
    name: string
  } | null
}

interface Expense {
  id: string
  description: string
  category?: string
  amount: number
  currency: string
  date: string
  splitType: string
  paidBy?: {
    id: string
    name: string | null
    email: string
  } | null
  paidByOfflineUser?: {
    id: string
    name: string
  } | null
  participants: ExpenseParticipant[]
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

interface EditExpenseDialogProps {
  expense: Expense
  groupMembers: GroupMember[]
  offlineUsers?: { id: string; name: string }[]
  open?: boolean
  onOpenChange?: (open: boolean) => void
  hideTrigger?: boolean
  onSuccess?: () => void
  children?: React.ReactNode
}

const shareTypeSchema = z
  .object({
    userId: z.string().optional(),
    offlineUserId: z.string().optional(),
    shareType: z.enum(['EQUAL', 'PERCENTAGE', 'EXACT', 'SHARES']),
    shareValue: z.number().min(0),
  })
  .refine((p) => Boolean((p.userId && !p.offlineUserId) || (p.offlineUserId && !p.userId)), {
    message: 'Exactly one of userId or offlineUserId is required',
  })

const expenseFormSchema = z.object({
  description: z
    .string()
    .min(1, 'Description is required')
    .max(500, 'Description must be less than 500 characters'),
  category: z.string().min(1, 'Category is required'),
  amount: z.number().positive('Amount must be positive'),
  paidById: z.string().min(1, 'Please select who paid'),
  date: z.string().min(1, 'Date is required'),
  participants: z.array(shareTypeSchema).min(1, 'At least one participant is required'),
  splitType: z.enum(['EQUAL', 'PERCENTAGE', 'EXACT', 'SHARES']),
})

type ExpenseFormData = z.infer<typeof expenseFormSchema>

export function EditExpenseDialog({
  expense,
  groupMembers,
  offlineUsers = [],
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
  hideTrigger = false,
  onSuccess,
  children,
}: EditExpenseDialogProps) {
  const [internalOpen, setInternalOpen] = useState(false)
  const isControlled = controlledOpen !== undefined
  const open = isControlled ? controlledOpen : internalOpen
  const setOpen = (next: boolean) => {
    if (!isControlled) setInternalOpen(next)
    controlledOnOpenChange?.(next)
  }
  const [isLoading, setIsLoading] = useState(false)
  const { toast } = useToast()
  const router = useRouter()

  const initialPaidById = expense.paidBy?.id
    ? expense.paidBy.id
    : expense.paidByOfflineUser?.id
      ? `offline:${expense.paidByOfflineUser.id}`
      : ''

  const form = useForm<ExpenseFormData>({
    resolver: zodResolver(expenseFormSchema),
    defaultValues: {
      description: expense.description,
      category: expense.category || 'General',
      amount: expense.amount,
      paidById: initialPaidById,
      date: toLocalDateInputValue(expense.date),
      splitType: expense.splitType as ShareType,
      participants: expense.participants.map((p) => ({
        userId: p.userId || undefined,
        offlineUserId: p.offlineUserId || undefined,
        shareType: p.shareType as ShareType,
        shareValue: p.shareValue,
      })),
    },
  })

  useEffect(() => {
    if (!open) return
    const nextPaidById = expense.paidBy?.id
      ? expense.paidBy.id
      : expense.paidByOfflineUser?.id
        ? `offline:${expense.paidByOfflineUser.id}`
        : ''
    form.reset({
      description: expense.description,
      category: expense.category || 'General',
      amount: expense.amount,
      paidById: nextPaidById,
      date: toLocalDateInputValue(expense.date),
      splitType: expense.splitType as ShareType,
      participants: expense.participants.map((p) => ({
        userId: p.userId || undefined,
        offlineUserId: p.offlineUserId || undefined,
        shareType: p.shareType as ShareType,
        shareValue: p.shareValue,
      })),
    })
  }, [open, expense, form])

  const { fields, append, remove, replace } = useFieldArray({
    control: form.control,
    name: 'participants',
  })

  const watchSplitType = form.watch('splitType')

  const [previewSplit, setPreviewSplit] = useState<Array<{ key: string; amount: number }>>([])
  const [previewValid, setPreviewValid] = useState(true)
  const [previewErrors, setPreviewErrors] = useState<string[]>([])

  useEffect(() => {
    const computePreview = (value: Partial<ExpenseFormData>) => {
      const amount = value.amount
      const splitType = value.splitType
      const participants = value.participants

      if (amount && amount > 0 && splitType && participants && participants.length > 0) {
        const participantsWithNames = participants.map((p) => {
          if (p?.userId) {
            const member = groupMembers.find((m) => m.userId === p.userId)
            return {
              userId: p.userId,
              name: member?.user.name || 'Member',
              shareType: splitType,
              shareValue: p.shareValue ?? 0,
            }
          }
          const offline = offlineUsers.find((o) => o.id === p?.offlineUserId)
          return {
            userId: `offline:${p?.offlineUserId || ''}`,
            name: offline?.name || 'Offline',
            shareType: splitType,
            shareValue: p?.shareValue ?? 0,
          }
        })

        const calculated = calculateSplit(amount, participantsWithNames, splitType)
        setPreviewValid(calculated.isValid)
        setPreviewErrors(calculated.errors)
        setPreviewSplit(
          calculated.participants.map((p) => ({ key: p.userId, amount: p.owedAmount }))
        )
      } else {
        setPreviewSplit([])
        setPreviewValid(false)
        setPreviewErrors([])
      }
    }

    computePreview(form.getValues())
    const subscription = form.watch((value) => {
      computePreview(value as Partial<ExpenseFormData>)
    })
    return () => subscription.unsubscribe()
  }, [form, groupMembers, offlineUsers, open, expense])

  const onInvalid = (formErrors: Record<string, { message?: string }>) => {
    const firstMsg = Object.values(formErrors).find((e) => e?.message)?.message
    toast({
      title: 'Please check the form',
      description: firstMsg || 'Some required fields are incomplete or invalid.',
      variant: 'destructive',
    })
  }

  const onSubmit = async (data: ExpenseFormData) => {
    setIsLoading(true)
    try {
      const response = await fetch(`/api/expenses/${expense.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...data,
          date: localDateInputToIso(data.date),
        }),
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to update expense')
      }

      toast({
        title: 'Success',
        description: 'Expense updated successfully',
      })

      setOpen(false)
      onSuccess?.()
      router.refresh()
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to update expense',
        variant: 'destructive',
      })
    } finally {
      setIsLoading(false)
    }
  }

  const addParticipant = (userId: string) => {
    const isAlreadyParticipant = fields.some((field) => field.userId === userId)
    if (isAlreadyParticipant) return

    append({
      userId,
      shareType: watchSplitType,
      shareValue: watchSplitType === 'EQUAL' ? 1 : 0,
    })
  }

  const removeParticipant = (index: number) => {
    if (fields.length > 1) {
      remove(index)
    }
  }

  const getShareLabel = (shareType: string) => {
    switch (shareType) {
      case 'PERCENTAGE':
        return '%'
      case 'EXACT':
        return expense.currency
      case 'SHARES':
        return 'shares'
      default:
        return ''
    }
  }

  return (
    <Blade open={open} onOpenChange={setOpen}>
      {!hideTrigger && (
        <BladeTrigger asChild>
          {children || (
            <Button variant="outline" size="sm">
              <Edit className="h-4 w-4" aria-hidden="true" />
              <span>Edit Expense</span>
            </Button>
          )}
        </BladeTrigger>
      )}
      <BladeContent size="xl" aria-labelledby="edit-expense-blade-title">
        <BladeHeader>
          <div className="flex items-center gap-2 text-xs font-medium text-primary">
            <Edit className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Update Entry</span>
          </div>
          <BladeTitle id="edit-expense-blade-title">Edit Expense</BladeTitle>
          <BladeDescription>
            Adjust amount, split method, or participants. Group balances recalculate automatically.
          </BladeDescription>
        </BladeHeader>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit, onInvalid)}
            className="flex min-h-0 flex-1 flex-col"
          >
            <BladeBody className="space-y-6">
              {/* Basic Details */}
              <div className="space-y-4">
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

                {/* Row 2: Amount, Date, and Paid by */}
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
                              <SelectValue placeholder="Select who paid" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {groupMembers.map((member) => (
                              <SelectItem key={member.userId} value={member.userId}>
                                <span className="flex items-center gap-2">
                                  <Avatar className="h-5 w-5 shrink-0 border border-border bg-transparent">
                                    <AvatarImage src={member.user.image || undefined} />
                                    <AvatarFallback className="bg-transparent text-[10px] font-medium text-foreground">
                                      {getInitials(member.user.name)}
                                    </AvatarFallback>
                                  </Avatar>
                                  <span className="truncate">{member.user.name || 'Member'}</span>
                                </span>
                              </SelectItem>
                            ))}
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
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              {/* Split Type */}
              <FormField
                control={form.control}
                name="splitType"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Split Method</FormLabel>
                    <FormControl>
                      <Tabs
                        value={field.value}
                        onValueChange={(nextType) => {
                          field.onChange(nextType)
                          const current = form.getValues('participants')
                          replace(
                            current.map((p) => ({
                              ...p,
                              shareType: nextType as ShareType,
                              shareValue: nextType === 'EQUAL' || nextType === 'SHARES' ? 1 : 0,
                            }))
                          )
                        }}
                      >
                        <TabsList className="grid w-full grid-cols-4">
                          <TabsTrigger value="EQUAL">Equal</TabsTrigger>
                          <TabsTrigger value="PERCENTAGE">Percentage</TabsTrigger>
                          <TabsTrigger value="EXACT">Exact Amount</TabsTrigger>
                          <TabsTrigger value="SHARES">Shares</TabsTrigger>
                        </TabsList>
                      </Tabs>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Participants */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-lg font-medium">Participants</h3>
                  <div className="flex flex-wrap gap-2">
                    {groupMembers
                      .filter((member) => !fields.some((field) => field.userId === member.userId))
                      .map((member) => (
                        <Button
                          key={member.userId}
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => addParticipant(member.userId)}
                        >
                          Add {member.user.name}
                        </Button>
                      ))}
                    {offlineUsers
                      .filter((o) => !fields.some((field) => field.offlineUserId === o.id))
                      .map((o) => (
                        <Button
                          key={`off-${o.id}`}
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            append({
                              offlineUserId: o.id,
                              shareType: watchSplitType,
                              shareValue: watchSplitType === 'EQUAL' ? 1 : 0,
                            })
                          }
                        >
                          Add {o.name} (Offline)
                        </Button>
                      ))}
                  </div>
                </div>

                <div className="space-y-3">
                  {fields.map((field, index) => {
                    const member = field.userId
                      ? groupMembers.find((m) => m.userId === field.userId)
                      : undefined
                    const offline = field.offlineUserId
                      ? offlineUsers.find((o) => o.id === field.offlineUserId)
                      : undefined
                    const previewKey = field.userId || `offline:${field.offlineUserId || ''}`
                    const preview = previewSplit.find((p) => p.key === previewKey)

                    return (
                      <div
                        key={field.id}
                        className="flex flex-wrap items-center gap-3 rounded-lg border p-4"
                      >
                        <div className="min-w-[140px] flex-1">
                          <div className="flex items-center gap-2 font-medium">
                            <Avatar
                              className={`h-6 w-6 shrink-0 border bg-transparent ${
                                offline ? 'border-dashed border-border' : 'border-border'
                              }`}
                            >
                              {!offline && <AvatarImage src={member?.user.image || undefined} />}
                              <AvatarFallback className="bg-transparent text-[10px] font-medium text-foreground">
                                {getInitials(offline ? offline.name : member?.user.name)}
                              </AvatarFallback>
                            </Avatar>
                            <span>{member?.user.name || offline?.name || 'Unknown'}</span>
                            {offline && (
                              <Badge variant="outline" className="text-xs">
                                Offline
                              </Badge>
                            )}
                          </div>
                        </div>

                        {watchSplitType !== 'EQUAL' && (
                          <FormField
                            control={form.control}
                            name={`participants.${index}.shareValue`}
                            render={({ field }) => (
                              <FormItem className="w-32">
                                <FormControl>
                                  <div className="flex items-center gap-2">
                                    <Input
                                      type="number"
                                      step={watchSplitType === 'SHARES' ? '1' : '0.01'}
                                      min="0"
                                      placeholder="0"
                                      {...field}
                                      onChange={(e) =>
                                        field.onChange(
                                          watchSplitType === 'SHARES'
                                            ? Math.max(0, parseInt(e.target.value, 10) || 0)
                                            : parseFloat(e.target.value) || 0
                                        )
                                      }
                                    />
                                    <span className="text-sm text-muted-foreground">
                                      {getShareLabel(watchSplitType)}
                                    </span>
                                  </div>
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        )}

                        <div className="w-24 text-right">
                          <div className="text-sm font-medium">
                            {preview ? formatCurrency(preview.amount, expense.currency) : '-'}
                          </div>
                        </div>

                        {fields.length > 1 && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => removeParticipant(index)}
                          >
                            Remove
                          </Button>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Preview Total */}
              <div className="rounded-xl border border-border/80 bg-surface p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-muted-foreground">Total Split</span>
                  <span className="num font-mono text-base font-semibold text-foreground">
                    {formatCurrency(
                      previewSplit.reduce((sum, p) => sum + p.amount, 0),
                      expense.currency
                    )}
                  </span>
                </div>
                {!previewValid && previewErrors.length > 0 && (
                  <div className="mt-2 space-y-0.5 text-sm text-destructive" role="alert">
                    {previewErrors.map((err, i) => (
                      <div key={i}>{err}</div>
                    ))}
                  </div>
                )}
              </div>
            </BladeBody>

            <BladeFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isLoading || !previewValid}>
                {isLoading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                Update Expense
              </Button>
            </BladeFooter>
          </form>
        </Form>
      </BladeContent>
    </Blade>
  )
}
