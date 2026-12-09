'use client'

import React, { useState } from 'react'
import {
  Blade,
  BladeBody,
  BladeContent,
  BladeDescription,
  BladeFooter,
  BladeHeader,
  BladeTitle,
} from '@/components/ui/blade'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { useToast } from '@/hooks/use-toast'
import { Loader2, UserPlus } from 'lucide-react'

export default function AddOfflineUserDialog({
  groupId,
  onAdded,
  onClose,
}: {
  groupId: string
  onAdded: (u: { id: string; name: string; boundUserId?: string | null }) => void
  onClose: () => void
}) {
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(false)
  const { toast } = useToast()

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    setLoading(true)
    try {
      const res = await fetch('/api/offline-users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ groupId, name: name.trim() }),
      })
      const data = await res.json()
      if (res.ok && data.id) {
        toast({
          title: 'Offline member added',
          description: `${data.name} can now be included in splits and settlements.`,
        })
        onAdded(data)
      } else {
        toast({
          title: 'Error',
          description: typeof data.error === 'string' ? data.error : 'Failed to add offline member',
          variant: 'destructive',
        })
      }
    } catch {
      toast({
        title: 'Network error',
        description: 'Could not reach server',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <Blade open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <BladeContent size="sm" aria-labelledby="add-offline-member-title">
        <BladeHeader>
          <div className="flex items-center gap-2 text-xs font-medium text-warning">
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Offline Participant</span>
          </div>
          <BladeTitle id="add-offline-member-title">Add Offline Member</BladeTitle>
          <BladeDescription>
            Track expenses for someone without a SplitMate account. Generate a claim link later to
            merge their expense history when they join.
          </BladeDescription>
        </BladeHeader>

        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <BladeBody className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="offline-member-name">
                Participant name{' '}
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              </Label>
              <Input
                id="offline-member-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Rohan, Airbnb Host"
                maxLength={100}
                required
                autoFocus
                disabled={loading}
              />
            </div>
          </BladeBody>

          <BladeFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading || !name.trim()}>
              {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {loading ? 'Adding...' : 'Add Member'}
            </Button>
          </BladeFooter>
        </form>
      </BladeContent>
    </Blade>
  )
}
