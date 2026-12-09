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
import { formatCurrency } from '@/lib/utils'
import AddExpenseDialog from '@/components/expenses/add-expense-dialog'
import { EditExpenseDialog } from '@/components/expenses/edit-expense-dialog'
import { DeleteExpenseDialog } from '@/components/expenses/delete-expense-dialog'
import { ExpenseCommentForm } from '@/components/expenses/expense-comment-form'
import { CommentItem } from '@/components/expenses/comment-item'
import {
  AlertCircle,
  ArrowUpRight,
  Copy,
  Edit,
  MessageSquare,
  Receipt,
  Trash2,
  Users,
} from 'lucide-react'

interface ExpenseDetailData {
  id: string
  description: string
  category?: string
  amount: number
  currency: string
  date: string
  splitType: string
  userShare: number
  currentUserId: string
  currentUserRole: string
  group: {
    id: string
    name: string
    description?: string | null
    iconEmoji?: string | null
    iconColor?: string | null
  }
  paidBy?: {
    id: string
    name: string | null
    email: string
    image?: string | null
  } | null
  paidByOfflineUser?: {
    id: string
    name: string
    boundUserId?: string | null
  } | null
  participants: Array<{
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
      image?: string | null
    } | null
    offlineUser?: {
      id: string
      name: string
      boundUserId?: string | null
    } | null
  }>
  comments: Array<{
    id: string
    content: string
    createdAt: string
    user: {
      id: string
      name: string | null
      email: string
      image?: string | null
    }
  }>
  groupMembers: Array<{
    id: string
    userId: string
    user: {
      id: string
      name: string | null
      email: string
      image?: string | null
    }
  }>
  offlineUsers: Array<{
    id: string
    name: string
    boundUserId?: string | null
  }>
}

interface ExpenseDetailBladeProps {
  expenseId: string | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onExpenseUpdated?: () => void
  onExpenseDeleted?: () => void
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

export function ExpenseDetailBlade({
  expenseId,
  open,
  onOpenChange,
  onExpenseUpdated,
  onExpenseDeleted,
}: ExpenseDetailBladeProps) {
  const [expense, setExpense] = useState<ExpenseDetailData | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [duplicateOpen, setDuplicateOpen] = useState(false)
  const [duplicateDraft, setDuplicateDraft] = useState<{
    currentUserId: string
    group: {
      id: string
      name: string
      currency: string
      members: ExpenseDetailData['groupMembers']
      offlineUsers: ExpenseDetailData['offlineUsers']
    }
    initialValues: {
      description: string
      category: string
      amount: number
      paidById: string
      splitType: 'EQUAL' | 'PERCENTAGE' | 'EXACT' | 'SHARES'
      participants: Array<{
        userId?: string
        offlineUserId?: string
        shareType: 'EQUAL' | 'PERCENTAGE' | 'EXACT' | 'SHARES'
        shareValue: number
      }>
    }
  } | null>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [editDraft, setEditDraft] = useState<{
    expense: {
      id: string
      description: string
      category?: string
      amount: number
      currency: string
      date: string
      splitType: string
      paidBy?: ExpenseDetailData['paidBy']
      paidByOfflineUser?: ExpenseDetailData['paidByOfflineUser']
      participants: ExpenseDetailData['participants']
    }
    groupMembers: ExpenseDetailData['groupMembers']
    offlineUsers: ExpenseDetailData['offlineUsers']
  } | null>(null)
  const router = useRouter()

  const fetchDetail = useCallback(
    async (signal?: AbortSignal) => {
      if (!expenseId) return
      setLoading(true)
      setError(null)
      try {
        const res = await fetch(`/api/expenses/${expenseId}`, { signal })
        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          throw new Error(data.error || 'Failed to load expense details')
        }
        const data: ExpenseDetailData = await res.json()
        setExpense(data)
      } catch (err) {
        if ((err as Error).name === 'AbortError') return
        setError(err instanceof Error ? err.message : 'Failed to load expense details')
      } finally {
        setLoading(false)
      }
    },
    [expenseId]
  )

  useEffect(() => {
    if (!open || !expenseId) {
      setExpense(null)
      setError(null)
      return
    }
    setExpense(null)
    setError(null)
    const controller = new AbortController()
    fetchDetail(controller.signal)
    return () => controller.abort()
  }, [open, expenseId, fetchDetail])

  const isUserPayer = Boolean(
    expense &&
    (expense.paidBy?.id === expense.currentUserId ||
      expense.paidByOfflineUser?.boundUserId === expense.currentUserId)
  )

  const payerName = expense
    ? expense.paidByOfflineUser
      ? expense.paidByOfflineUser.name
      : expense.paidBy?.name || 'Unknown'
    : ''

  const handleStartEdit = () => {
    if (!expense) return
    const nextOfflineUsers = expense.offlineUsers.filter(
      (o) =>
        !o.boundUserId ||
        o.id === expense.paidByOfflineUser?.id ||
        expense.participants.some((p) => (p.offlineUserId || p.offlineUser?.id) === o.id)
    )
    setEditDraft({
      expense: {
        id: expense.id,
        description: expense.description,
        category: expense.category,
        amount: expense.amount,
        currency: expense.currency,
        date: expense.date,
        splitType: expense.splitType,
        paidBy: expense.paidBy,
        paidByOfflineUser: expense.paidByOfflineUser,
        participants: expense.participants.map((p) => ({
          id: p.id,
          userId: p.userId,
          offlineUserId: p.offlineUserId || (p.offlineUser ? p.offlineUser.id : undefined),
          shareType: p.shareType,
          shareValue: p.shareValue,
          owedAmount: p.owedAmount,
          user: p.user
            ? {
                id: p.user.id,
                name: p.user.name,
                email: p.user.email,
              }
            : null,
          offlineUser: p.offlineUser,
        })),
      },
      groupMembers: expense.groupMembers,
      offlineUsers: nextOfflineUsers,
    })
    onOpenChange(false)
    window.setTimeout(() => {
      setEditOpen(true)
    }, 180)
  }

  const handleStartDuplicate = () => {
    if (!expense) return
    const paidById = expense.paidByOfflineUser
      ? `offline:${expense.paidByOfflineUser.id}`
      : expense.paidBy?.id || expense.currentUserId

    setDuplicateDraft({
      currentUserId: expense.currentUserId,
      group: {
        id: expense.group.id,
        name: expense.group.name,
        currency: expense.currency,
        members: expense.groupMembers,
        offlineUsers: expense.offlineUsers,
      },
      initialValues: {
        description: expense.description,
        category: expense.category || 'General',
        amount: expense.amount,
        paidById,
        splitType: (expense.splitType as 'EQUAL' | 'PERCENTAGE' | 'EXACT' | 'SHARES') || 'EQUAL',
        participants: expense.participants.map((p) => ({
          ...(p.userId ? { userId: p.userId } : {}),
          ...(p.offlineUserId || p.offlineUser?.id
            ? { offlineUserId: p.offlineUserId || p.offlineUser?.id }
            : {}),
          shareType: (p.shareType || expense.splitType || 'EQUAL') as
            'EQUAL' | 'PERCENTAGE' | 'EXACT' | 'SHARES',
          shareValue: Number(p.shareValue),
        })),
      },
    })
    onOpenChange(false)
    window.setTimeout(() => {
      setDuplicateOpen(true)
    }, 180)
  }

  return (
    <>
      <Blade open={open} onOpenChange={onOpenChange}>
        <BladeContent size="xl" aria-labelledby="expense-detail-blade-title">
          <BladeHeader className="bg-card-header">
            {loading && !expense ? (
              <div className="space-y-2">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-6 w-56" />
                <Skeleton className="h-4 w-44" />
              </div>
            ) : expense ? (
              <>
                <BladeTitle id="expense-detail-blade-title">{expense.description}</BladeTitle>
                <BladeDescription className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span>
                    Paid by {payerName}
                    {isUserPayer && ' (You)'}
                  </span>
                  <span>·</span>
                  <span className="num font-mono">
                    {new Date(expense.date).toLocaleDateString('en-IN', {
                      weekday: 'short',
                      year: 'numeric',
                      month: 'short',
                      day: '2-digit',
                    })}
                  </span>
                </BladeDescription>
              </>
            ) : (
              <>
                <BladeTitle id="expense-detail-blade-title">Expense details</BladeTitle>
                <BladeDescription>Receipt, participant shares, and comments</BladeDescription>
              </>
            )}
          </BladeHeader>

          <BladeBody className="space-y-6">
            {loading && !expense ? (
              <div className="space-y-6">
                <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-3">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div key={i} className="space-y-2 bg-card p-4">
                      <Skeleton className="h-3 w-20" />
                      <Skeleton className="h-6 w-24" />
                    </div>
                  ))}
                </div>
                <div className="space-y-3">
                  <Skeleton className="h-5 w-36" />
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between rounded-lg border border-border/70 p-3"
                    >
                      <div className="flex items-center gap-3">
                        <Skeleton className="h-8 w-8 rounded-full" />
                        <div className="space-y-1.5">
                          <Skeleton className="h-4 w-28" />
                          <Skeleton className="h-3 w-20" />
                        </div>
                      </div>
                      <Skeleton className="h-4 w-16" />
                    </div>
                  ))}
                </div>
              </div>
            ) : error ? (
              <div className="flex flex-col items-center justify-center space-y-3 py-12 text-center">
                <AlertCircle className="h-8 w-8 text-destructive" aria-hidden="true" />
                <p className="text-sm font-medium text-destructive">{error}</p>
                <Button variant="outline" size="sm" onClick={() => fetchDetail()}>
                  Try again
                </Button>
              </div>
            ) : expense ? (
              <>
                {/* Summary Strip */}
                <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-3">
                  <div className="bg-surface/60 p-4">
                    <p className="text-xs font-medium text-muted-foreground">Total amount</p>
                    <p className="num mt-1 font-mono text-xl font-medium text-foreground">
                      {formatCurrency(expense.amount, expense.currency)}
                    </p>
                  </div>
                  <div className="bg-surface/60 p-4">
                    <p className="text-xs font-medium text-muted-foreground">Your share</p>
                    <p className="num mt-1 font-mono text-xl font-medium text-primary">
                      {formatCurrency(expense.userShare, expense.currency)}
                    </p>
                  </div>
                  <div className="col-span-2 bg-surface/60 p-4 sm:col-span-1">
                    <p className="text-xs font-medium text-muted-foreground">Split type</p>
                    <p className="mt-1 text-xl font-medium capitalize text-foreground">
                      {expense.splitType.toLowerCase()}
                    </p>
                  </div>
                </div>

                {/* Paid by */}
                <div className="flex items-center justify-between rounded-xl border border-border/80 bg-surface/40 px-4 py-3">
                  <div className="flex items-center gap-3">
                    <Avatar className="h-8 w-8 border border-border">
                      <AvatarImage src={expense.paidBy?.image || undefined} />
                      <AvatarFallback className="text-xs font-medium">
                        {getInitials(payerName)}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="text-xs text-muted-foreground">Paid by</p>
                      <p className="text-sm font-medium text-foreground">
                        {payerName}
                        {isUserPayer && ' (You)'}
                        {expense.paidByOfflineUser && ' · Offline'}
                      </p>
                    </div>
                  </div>
                  <Receipt className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                </div>

                {/* Split breakdown */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-2 text-sm font-medium text-foreground">
                      <Users className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                      <span>Split breakdown ({expense.participants.length})</span>
                    </h3>
                  </div>

                  <div className="divide-y divide-border/70 rounded-xl border border-border/80">
                    {expense.participants.map((participant) => {
                      const pName =
                        participant.user?.name || participant.offlineUser?.name || 'Unknown'
                      const isOfflineParticipant =
                        !participant.user && Boolean(participant.offlineUser)
                      const isCurrentUser =
                        participant.userId === expense.currentUserId ||
                        participant.offlineUser?.boundUserId === expense.currentUserId

                      return (
                        <div
                          key={participant.id}
                          className="flex items-center justify-between gap-3 px-4 py-3"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <Avatar className="h-8 w-8 shrink-0 border border-border">
                              <AvatarImage src={participant.user?.image || undefined} />
                              <AvatarFallback className="text-xs">
                                {getInitials(pName)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-foreground">
                                <span className="truncate">
                                  {pName}
                                  {isCurrentUser && ' (You)'}
                                </span>
                                {isOfflineParticipant && (
                                  <Badge variant="secondary" className="text-[11px]">
                                    Offline
                                  </Badge>
                                )}
                              </div>
                              <p className="num font-mono text-xs text-muted-foreground">
                                {participant.shareType.toLowerCase()} (
                                {participant.shareType === 'PERCENTAGE'
                                  ? `${participant.shareValue}%`
                                  : participant.shareType === 'EXACT'
                                    ? formatCurrency(participant.shareValue, expense.currency)
                                    : participant.shareValue}
                                )
                              </p>
                            </div>
                          </div>
                          <span className="num shrink-0 font-mono text-sm font-medium text-foreground">
                            {formatCurrency(participant.owedAmount, expense.currency)}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* Comments */}
                <div className="space-y-4 border-t border-border/80 pt-5">
                  <h3 className="flex items-center gap-2 text-sm font-medium text-foreground">
                    <MessageSquare className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                    <span>Comments ({expense.comments.length})</span>
                  </h3>

                  {expense.comments.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-border/80 py-5 text-center text-xs text-muted-foreground">
                      No comments yet. Add a note below if needed.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {expense.comments.map((comment) => (
                        <div
                          key={comment.id}
                          className="flex gap-3 rounded-lg border border-border/60 bg-surface p-3.5"
                        >
                          <Avatar className="h-7 w-7 shrink-0">
                            <AvatarImage src={comment.user.image || undefined} />
                            <AvatarFallback className="text-[10px]">
                              {getInitials(comment.user.name)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0 flex-1">
                            <div className="mb-1 flex items-center gap-2">
                              <span className="text-sm font-medium text-foreground">
                                {comment.user.name || 'Member'}
                              </span>
                              <span className="num font-mono text-xs text-muted-foreground">
                                {new Date(comment.createdAt).toLocaleDateString('en-IN', {
                                  day: '2-digit',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>
                            <div className="flex items-start justify-between gap-2">
                              <CommentItem
                                expenseId={expense.id}
                                commentId={comment.id}
                                content={comment.content}
                                canEdit={
                                  comment.user.id === expense.currentUserId ||
                                  expense.currentUserRole === 'OWNER' ||
                                  expense.currentUserRole === 'ADMIN'
                                }
                                onSuccess={() => fetchDetail()}
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <ExpenseCommentForm expenseId={expense.id} onSuccess={() => fetchDetail()} />
                </div>
              </>
            ) : null}
          </BladeBody>

          {expense && (
            <BladeFooter className="flex-wrap gap-2">
              <Button variant="outline" size="sm" asChild className="sm:mr-auto">
                <Link href={`/groups/${expense.group.id}`} onClick={() => onOpenChange(false)}>
                  <span>View group</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Button>

              <Button variant="outline" size="sm" onClick={handleStartDuplicate}>
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>Duplicate</span>
              </Button>

              <DeleteExpenseDialog
                expenseId={expense.id}
                expenseDescription={expense.description}
                onSuccess={() => {
                  onOpenChange(false)
                  onExpenseDeleted?.()
                  router.refresh()
                }}
              >
                <Button variant="destructive" size="sm">
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span>Delete expense</span>
                </Button>
              </DeleteExpenseDialog>

              <Button variant="outline" size="sm" onClick={handleStartEdit}>
                <Edit className="h-4 w-4" aria-hidden="true" />
                <span>Edit expense</span>
              </Button>
            </BladeFooter>
          )}
        </BladeContent>
      </Blade>

      {duplicateDraft && (
        <AddExpenseDialog
          hideTrigger
          title="Duplicate Expense"
          groups={[duplicateDraft.group]}
          currentUserId={duplicateDraft.currentUserId}
          open={duplicateOpen}
          onOpenChange={(nextOpen) => {
            setDuplicateOpen(nextOpen)
            if (!nextOpen) setDuplicateDraft(null)
          }}
          initialValues={duplicateDraft.initialValues}
          onSuccess={() => {
            onExpenseUpdated?.()
            router.refresh()
          }}
        />
      )}

      {editDraft && (
        <EditExpenseDialog
          hideTrigger
          expense={editDraft.expense}
          groupMembers={editDraft.groupMembers}
          offlineUsers={editDraft.offlineUsers}
          open={editOpen}
          onOpenChange={(nextOpen) => {
            setEditOpen(nextOpen)
            if (!nextOpen) setEditDraft(null)
          }}
          onSuccess={() => {
            onExpenseUpdated?.()
            router.refresh()
          }}
        />
      )}
    </>
  )
}
