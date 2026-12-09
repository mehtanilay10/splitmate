'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Pencil, Trash2, Check, X, Loader2 } from 'lucide-react'
import { useToast } from '@/hooks/use-toast'

interface CommentItemProps {
  expenseId: string
  commentId: string
  content: string
  canEdit: boolean
  onSuccess?: () => void
}

export function CommentItem({
  expenseId,
  commentId,
  content,
  canEdit,
  onSuccess,
}: CommentItemProps) {
  const [isEditing, setIsEditing] = useState(false)
  const [editContent, setEditContent] = useState(content)
  const [isSaving, setIsSaving] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const router = useRouter()
  const { toast } = useToast()

  const url = `/api/expenses/${expenseId}/comments/${commentId}`

  const handleSave = async () => {
    const trimmed = editContent.trim()
    if (!trimmed || trimmed === content) {
      setIsEditing(false)
      setEditContent(content)
      return
    }
    setIsSaving(true)
    try {
      const response = await fetch(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: trimmed }),
      })
      if (!response.ok) throw new Error('Failed to update comment')
      toast({ title: 'Comment updated' })
      setIsEditing(false)
      onSuccess?.()
      router.refresh()
    } catch {
      toast({ title: 'Error', description: 'Failed to update comment.', variant: 'destructive' })
    } finally {
      setIsSaving(false)
    }
  }

  const handleDelete = async () => {
    setIsDeleting(true)
    try {
      const response = await fetch(url, { method: 'DELETE' })
      if (!response.ok) throw new Error('Failed to delete comment')
      toast({ title: 'Comment deleted' })
      onSuccess?.()
      router.refresh()
    } catch {
      toast({ title: 'Error', description: 'Failed to delete comment.', variant: 'destructive' })
    } finally {
      setIsDeleting(false)
    }
  }

  if (isEditing) {
    return (
      <div className="flex-1 space-y-2">
        <Textarea
          value={editContent}
          onChange={(e) => setEditContent(e.target.value)}
          rows={2}
          className="resize-none text-sm"
          maxLength={1000}
          disabled={isSaving}
          autoFocus
        />
        <div className="flex justify-end gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setIsEditing(false)
              setEditContent(content)
            }}
            disabled={isSaving}
          >
            <X className="mr-1 h-4 w-4" /> Cancel
          </Button>
          <Button size="sm" onClick={handleSave} disabled={!editContent.trim() || isSaving}>
            {isSaving ? (
              <Loader2 className="mr-1 h-4 w-4 animate-spin" />
            ) : (
              <Check className="mr-1 h-4 w-4" />
            )}
            Save
          </Button>
        </div>
      </div>
    )
  }

  return (
    <>
      <p className="flex-1 text-sm">{content}</p>
      {canEdit && (
        <div className="flex items-start gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={() => setIsEditing(true)}
            aria-label="Edit comment"
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-destructive hover:text-destructive"
                aria-label="Delete comment"
                disabled={isDeleting}
              >
                {isDeleting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete comment?</AlertDialogTitle>
                <AlertDialogDescription>
                  This will permanently remove the comment. This action cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleDelete}>Delete</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      )}
    </>
  )
}
