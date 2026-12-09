'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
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
import { AlertTriangle, Loader2, Trash2 } from 'lucide-react'
import { useToast } from '@/hooks/use-toast'

interface DeleteExpenseDialogProps {
  expenseId: string
  expenseDescription: string
  onSuccess?: () => void
  children?: React.ReactNode
}

export function DeleteExpenseDialog({
  expenseId,
  expenseDescription,
  onSuccess,
  children,
}: DeleteExpenseDialogProps) {
  const [open, setOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const { toast } = useToast()
  const router = useRouter()

  const handleDelete = async () => {
    setIsLoading(true)
    try {
      const response = await fetch(`/api/expenses/${expenseId}`, {
        method: 'DELETE',
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to delete expense')
      }

      toast({
        title: 'Expense deleted',
        description: 'Group balances have been recalculated.',
      })

      setOpen(false)

      if (onSuccess) {
        onSuccess()
      } else {
        router.push('/transactions')
        router.refresh()
      }
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to delete expense',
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
          <Button variant="destructive" size="sm">
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>Delete Expense</span>
          </Button>
        )}
      </BladeTrigger>
      <BladeContent size="sm" aria-labelledby="delete-expense-blade-title">
        <BladeHeader>
          <div className="flex items-center gap-2 text-xs font-medium text-destructive">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Permanent Removal</span>
          </div>
          <BladeTitle id="delete-expense-blade-title">Delete Expense</BladeTitle>
          <BladeDescription>Review the split impact before removing this expense.</BladeDescription>
        </BladeHeader>

        <BladeBody className="space-y-4">
          <div className="space-y-2 rounded-xl border border-destructive/30 bg-destructive/10 p-4">
            <p className="text-sm font-medium text-foreground">
              &ldquo;{expenseDescription}&rdquo;
            </p>
            <p className="text-sm text-muted-foreground">
              This action cannot be undone. All participants will see this entry removed and group
              balances will be recalculated immediately.
            </p>
          </div>
        </BladeBody>

        <BladeFooter>
          <Button
            type="button"
            variant="outline"
            autoFocus
            onClick={() => setOpen(false)}
            disabled={isLoading}
          >
            Cancel
          </Button>
          <Button type="button" variant="destructive" onClick={handleDelete} disabled={isLoading}>
            {isLoading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Delete Expense
          </Button>
        </BladeFooter>
      </BladeContent>
    </Blade>
  )
}
