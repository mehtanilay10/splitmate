'use client'

import React, { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import {
  Blade,
  BladeBody,
  BladeContent,
  BladeDescription,
  BladeFooter,
  BladeHeader,
  BladeTitle,
} from '@/components/ui/blade'
import { Label } from '@/components/ui/label'
import { Pencil, Link2, Trash2, Plus, AlertTriangle, Loader2 } from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import AddOfflineUserDialog from './AddOfflineUserDialog'

type OfflineUser = {
  id: string
  name?: string | null
  boundUserId?: string | null
  boundUser?: { id: string; name?: string | null } | null
}

export default function OfflineMembersSection({
  groupId,
  canManage = false,
}: {
  groupId: string
  canManage?: boolean
}) {
  const [offlineUsers, setOfflineUsers] = useState<OfflineUser[]>([])
  const [showNew, setShowNew] = useState(false)
  const [editingUser, setEditingUser] = useState<OfflineUser | null>(null)
  const [deletingUser, setDeletingUser] = useState<OfflineUser | null>(null)
  const [editName, setEditName] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)
  const router = useRouter()
  const { toast } = useToast()

  const loadOfflineUsers = useCallback(async () => {
    try {
      const r = await fetch(`/api/groups/${groupId}/offline-users`)
      if (r.ok) {
        const data = await r.json()
        setOfflineUsers(Array.isArray(data) ? data : [])
      }
    } catch {
      // Ignore fetch errors on unmount
    }
  }, [groupId])

  useEffect(() => {
    loadOfflineUsers()
    const handler = (e: Event) => {
      const custom = e as CustomEvent<{ groupId?: string }>
      if (!custom.detail?.groupId || custom.detail.groupId === groupId) {
        loadOfflineUsers()
      }
    }
    window.addEventListener('offline-users-updated', handler)
    return () => window.removeEventListener('offline-users-updated', handler)
  }, [groupId, loadOfflineUsers])

  // Bound offline users are merged into real members and no longer displayed separately
  const unboundOfflineUsers = offlineUsers.filter((u) => !u.boundUserId)

  async function onAdded(user: OfflineUser) {
    setShowNew(false)
    setOfflineUsers((s) => [user, ...s])
    router.refresh()
  }

  async function generateLink(id: string) {
    try {
      const res = await fetch('/api/offline-users/claim-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ offlineUserId: id }),
      })
      const data = await res.json()
      if (res.ok && data.claimCode) {
        const url = `${location.origin}/bind/${data.claimCode}`
        await navigator.clipboard.writeText(url)
        toast({
          title: 'Claim link copied',
          description:
            'Share this link so the member can claim their offline profile. Expires in 7 days.',
        })
      } else {
        toast({
          title: 'Error',
          description: data.error || 'Error creating claim link',
          variant: 'destructive',
        })
      }
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to create claim link',
        variant: 'destructive',
      })
    }
  }

  async function handleRename(e: React.FormEvent) {
    e.preventDefault()
    if (!editingUser || !editName.trim()) return
    setSavingEdit(true)
    try {
      const res = await fetch(`/api/offline-users/${editingUser.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: editName.trim() }),
      })
      const data = await res.json()
      if (res.ok && data.id) {
        setOfflineUsers((s) => s.map((u) => (u.id === data.id ? { ...u, name: data.name } : u)))
        toast({ title: 'Renamed', description: `Offline member renamed to ${data.name}.` })
        setEditingUser(null)
        router.refresh()
      } else {
        toast({
          title: 'Error',
          description: data.error || 'Failed to rename offline member',
          variant: 'destructive',
        })
      }
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to rename offline member',
        variant: 'destructive',
      })
    } finally {
      setSavingEdit(false)
    }
  }

  async function remove(id: string) {
    try {
      const res = await fetch(`/api/offline-users/${id}`, { method: 'DELETE' })
      const data = await res.json()
      if (res.ok && data.ok) {
        setOfflineUsers((s) => s.filter((x) => x.id !== id))
        toast({ title: 'Deleted', description: 'Offline member removed.' })
        router.refresh()
      } else {
        toast({
          title: 'Cannot delete member',
          description: data.error || 'Error deleting offline member',
          variant: 'destructive',
        })
      }
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to delete offline member',
        variant: 'destructive',
      })
    }
  }

  return (
    <div className="border-t pt-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-medium text-muted-foreground">
          Offline Members ({unboundOfflineUsers.length})
        </h3>
        {canManage && (
          <Button size="sm" variant="outline" onClick={() => setShowNew(true)}>
            <Plus className="mr-1 h-3.5 w-3.5" />
            Add
          </Button>
        )}
      </div>

      {unboundOfflineUsers.length === 0 ? (
        <p className="text-xs text-muted-foreground">No unbound offline members.</p>
      ) : (
        <div className="space-y-2">
          {unboundOfflineUsers.map((u) => (
            <div
              key={u.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"
            >
              <div className="flex min-w-0 items-center gap-3">
                <Avatar className="h-8 w-8 shrink-0 border border-border">
                  <AvatarFallback className="text-xs font-medium">
                    {(u.name || '?')
                      .split(' ')
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((w) => w[0])
                      .join('')
                      .toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <span className="truncate text-sm font-medium">{u.name}</span>
                <Badge variant="secondary" className="text-xs">
                  Offline
                </Badge>
              </div>
              {canManage && (
                <div className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setEditingUser(u)
                      setEditName(u.name || '')
                    }}
                    title="Rename offline member"
                  >
                    <Pencil className="mr-1 h-3.5 w-3.5" />
                    Rename
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => generateLink(u.id)}
                    title="Copy claim link"
                  >
                    <Link2 className="mr-1 h-3.5 w-3.5" />
                    Claim Link
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    onClick={() => setDeletingUser(u)}
                    aria-label={`Delete ${u.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="sr-only">Delete</span>
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {showNew && (
        <AddOfflineUserDialog
          groupId={groupId}
          onAdded={onAdded}
          onClose={() => setShowNew(false)}
        />
      )}

      {editingUser && (
        <Blade open onOpenChange={(isOpen) => !isOpen && setEditingUser(null)}>
          <BladeContent size="sm" aria-labelledby="rename-offline-member-title">
            <BladeHeader>
              <div className="flex items-center gap-2 text-xs font-medium text-primary">
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Offline Participant</span>
              </div>
              <BladeTitle id="rename-offline-member-title">Rename Offline Member</BladeTitle>
              <BladeDescription>
                Update the display name for {editingUser.name} across all expenses and balances.
              </BladeDescription>
            </BladeHeader>

            <form onSubmit={handleRename} className="flex min-h-0 flex-1 flex-col">
              <BladeBody className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="edit-offline-name">Member name</Label>
                  <Input
                    id="edit-offline-name"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="Member name"
                    maxLength={100}
                    required
                    autoFocus
                    disabled={savingEdit}
                  />
                </div>
              </BladeBody>

              <BladeFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditingUser(null)}
                  disabled={savingEdit}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={savingEdit || !editName.trim()}>
                  {savingEdit && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  {savingEdit ? 'Saving...' : 'Save Name'}
                </Button>
              </BladeFooter>
            </form>
          </BladeContent>
        </Blade>
      )}

      {deletingUser && (
        <Blade open onOpenChange={(isOpen) => !isOpen && setDeletingUser(null)}>
          <BladeContent size="sm" aria-labelledby="delete-offline-member-title">
            <BladeHeader>
              <div className="flex items-center gap-2 text-xs font-medium text-destructive">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Remove Participant</span>
              </div>
              <BladeTitle id="delete-offline-member-title">Delete {deletingUser.name}?</BladeTitle>
              <BladeDescription>Unused offline members can be removed safely.</BladeDescription>
            </BladeHeader>

            <BladeBody>
              <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-muted-foreground">
                Members with existing expenses or settlements cannot be removed so expense history
                remains accurate.
              </div>
            </BladeBody>

            <BladeFooter>
              <Button
                type="button"
                variant="outline"
                autoFocus
                onClick={() => setDeletingUser(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={async () => {
                  const id = deletingUser.id
                  setDeletingUser(null)
                  await remove(id)
                }}
              >
                Delete Member
              </Button>
            </BladeFooter>
          </BladeContent>
        </Blade>
      )}
    </div>
  )
}
