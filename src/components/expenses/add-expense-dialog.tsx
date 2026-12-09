'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Blade,
  BladeContent,
  BladeDescription,
  BladeHeader,
  BladeTitle,
  BladeTrigger,
} from '@/components/ui/blade'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Plus } from 'lucide-react'
import { ExpenseForm, type ExpenseFormInitialValues } from './expense-form'
import { DEFAULT_GROUP_CURRENCY } from '@/lib/group-icons'

interface ExpenseGroupMember {
  id?: string
  userId: string
  user: {
    id?: string
    name: string | null
    email: string
    image?: string | null
  }
}

interface ExpenseGroup {
  id: string
  name?: string
  currency?: string
  members: ExpenseGroupMember[]
  offlineUsers?: { id: string; name: string; boundUserId?: string | null }[]
}

interface AddExpenseDialogProps {
  groups: ExpenseGroup[]
  currentUserId: string
  open?: boolean
  onOpenChange?: (open: boolean) => void
  hideTrigger?: boolean
  initialValues?: ExpenseFormInitialValues
  title?: string
  onSuccess?: () => void
}

export default function AddExpenseDialog({
  groups,
  currentUserId,
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
  hideTrigger = false,
  initialValues,
  title = 'Add Expense',
  onSuccess,
}: AddExpenseDialogProps) {
  const [internalOpen, setInternalOpen] = useState(false)
  const isControlled = controlledOpen !== undefined
  const open = isControlled ? controlledOpen : internalOpen
  const setOpen = (next: boolean) => {
    if (!isControlled) setInternalOpen(next)
    controlledOnOpenChange?.(next)
  }
  const [selectedGroupId, setSelectedGroupId] = useState(groups[0]?.id)
  const router = useRouter()

  const selectedGroup = groups.find((g) => g.id === selectedGroupId) ?? groups[0]

  if (!selectedGroup) {
    return null
  }

  return (
    <Blade open={open} onOpenChange={setOpen}>
      {!hideTrigger && (
        <BladeTrigger asChild>
          <Button size="sm" className="min-h-10 w-full sm:w-auto">
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Expense</span>
          </Button>
        </BladeTrigger>
      )}
      <BladeContent size="xl" aria-labelledby="add-expense-blade-title">
        <BladeHeader>
          <BladeTitle id="add-expense-blade-title">{title}</BladeTitle>
          <BladeDescription>
            Record who paid and how the amount splits across group members and offline participants.
          </BladeDescription>
        </BladeHeader>

        <ExpenseForm
          key={`${selectedGroup.id}:${(selectedGroup.offlineUsers ?? [])
            .map((o) => o.id)
            .join(',')}`}
          embedded
          topContent={
            groups.length > 1 ? (
              <div className="space-y-2">
                <Label htmlFor="expense-group-select">Group</Label>
                <Select value={selectedGroup.id} onValueChange={setSelectedGroupId}>
                  <SelectTrigger id="expense-group-select">
                    <SelectValue placeholder="Select a group" />
                  </SelectTrigger>
                  <SelectContent>
                    {groups.map((group) => (
                      <SelectItem key={group.id} value={group.id}>
                        {group.name || 'Group'}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : undefined
          }
          groupId={selectedGroup.id}
          groupCurrency={selectedGroup.currency || DEFAULT_GROUP_CURRENCY}
          groupMembers={selectedGroup.members.map((m) => ({
            id: m.id || m.userId,
            userId: m.userId,
            user: {
              id: m.user.id || m.userId,
              name: m.user.name,
              email: m.user.email,
              image: m.user.image ?? null,
            },
          }))}
          currentUserId={currentUserId}
          offlineUsers={selectedGroup.offlineUsers}
          initialValues={initialValues}
          onCancel={() => setOpen(false)}
          onSuccess={() => {
            setOpen(false)
            onSuccess?.()
            try {
              router.refresh()
            } catch {}
          }}
        />
      </BladeContent>
    </Blade>
  )
}
