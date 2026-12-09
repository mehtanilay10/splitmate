'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Crown, Shield, User, MoreVertical, UserMinus, ArrowUpDown } from 'lucide-react'
import { useToast } from '@/hooks/use-toast'

export type MemberRole = 'OWNER' | 'ADMIN' | 'MEMBER'

export interface GroupMemberItem {
  id: string
  userId: string
  role: MemberRole
  user: {
    id: string
    name: string | null
    email: string
    image: string | null
  }
}

interface GroupMembersCardProps {
  groupId: string
  members: GroupMemberItem[]
  currentUserId: string
  currentUserRole: MemberRole
}

function getInitials(name: string | null | undefined): string {
  if (!name) return '?'
  return name
    .split(' ')
    .map((word) => word[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

export function GroupMembersCard({
  groupId,
  members,
  currentUserId,
  currentUserRole,
}: GroupMembersCardProps) {
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null)
  const router = useRouter()
  const { toast } = useToast()

  const handleRoleChange = async (memberId: string, role: MemberRole) => {
    setBusyMemberId(memberId)
    try {
      const res = await fetch(`/api/groups/${groupId}/members/${memberId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to update role')

      toast({
        title: 'Role updated',
        description: `Member role updated to ${role.toLowerCase()}.`,
      })
      router.refresh()
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to update role',
        variant: 'destructive',
      })
    } finally {
      setBusyMemberId(null)
    }
  }

  const handleRemove = async (member: GroupMemberItem) => {
    setBusyMemberId(member.id)
    try {
      const res = await fetch(`/api/groups/${groupId}/members/${member.id}`, {
        method: 'DELETE',
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to remove member')

      if (member.userId === currentUserId) {
        toast({ title: 'Left group', description: 'You have left the group.' })
        router.push('/groups')
      } else {
        toast({
          title: 'Member removed',
          description: `${member.user.name || 'Member'} has been removed.`,
        })
      }
      router.refresh()
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to remove member',
        variant: 'destructive',
      })
    } finally {
      setBusyMemberId(null)
    }
  }

  return (
    <div className="space-y-3">
      {members.map((member) => {
        const isSelf = member.userId === currentUserId
        const canManageRole =
          member.role !== 'OWNER' &&
          (currentUserRole === 'OWNER' || (currentUserRole === 'ADMIN' && member.role === 'MEMBER'))
        const canTransferOwner = currentUserRole === 'OWNER' && !isSelf
        const canRemove =
          member.role !== 'OWNER' &&
          (isSelf ||
            currentUserRole === 'OWNER' ||
            (currentUserRole === 'ADMIN' && member.role === 'MEMBER'))

        const showActions = canManageRole || canTransferOwner || canRemove

        return (
          <div key={member.id} className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-3">
              <Avatar className="h-8 w-8 shrink-0">
                <AvatarImage src={member.user.image || undefined} />
                <AvatarFallback>{getInitials(member.user.name)}</AvatarFallback>
              </Avatar>
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-sm font-medium">
                  {member.user.name || 'Member'}
                  {isSelf && <span className="text-muted-foreground"> (You)</span>}
                </span>
                {isSelf && (
                  <span className="truncate text-xs text-muted-foreground">
                    {member.user.email}
                  </span>
                )}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Badge
                variant={
                  member.role === 'OWNER'
                    ? 'default'
                    : member.role === 'ADMIN'
                      ? 'secondary'
                      : 'outline'
                }
                className="flex items-center gap-1 capitalize"
              >
                {member.role === 'OWNER' ? (
                  <Crown className="h-3 w-3" />
                ) : member.role === 'ADMIN' ? (
                  <Shield className="h-3 w-3" />
                ) : (
                  <User className="h-3 w-3" />
                )}
                {member.role.toLowerCase()}
              </Badge>
              {showActions && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      disabled={busyMemberId === member.id}
                      aria-label="Member actions"
                    >
                      <MoreVertical className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {canManageRole && member.role === 'MEMBER' && (
                      <DropdownMenuItem onClick={() => handleRoleChange(member.id, 'ADMIN')}>
                        <Shield className="mr-2 h-4 w-4" />
                        Make Admin
                      </DropdownMenuItem>
                    )}
                    {canManageRole && member.role === 'ADMIN' && (
                      <DropdownMenuItem onClick={() => handleRoleChange(member.id, 'MEMBER')}>
                        <User className="mr-2 h-4 w-4" />
                        Demote to Member
                      </DropdownMenuItem>
                    )}
                    {canTransferOwner && (
                      <DropdownMenuItem onClick={() => handleRoleChange(member.id, 'OWNER')}>
                        <ArrowUpDown className="mr-2 h-4 w-4" />
                        Transfer Ownership
                      </DropdownMenuItem>
                    )}
                    {(canManageRole || canTransferOwner) && canRemove && <DropdownMenuSeparator />}
                    {canRemove && (
                      <DropdownMenuItem
                        className="text-destructive focus:text-destructive"
                        onClick={() => handleRemove(member)}
                      >
                        <UserMinus className="mr-2 h-4 w-4" />
                        {isSelf ? 'Leave Group' : 'Remove Member'}
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
