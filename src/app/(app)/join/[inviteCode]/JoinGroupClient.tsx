'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Users, CheckCircle, AlertCircle, Loader2 } from 'lucide-react'
import { useToast } from '@/hooks/use-toast'

interface Group {
  id: string
  name: string
  description: string | null
  _count: {
    members: number
  }
}

interface JoinGroupClientProps {
  inviteCode: string
  group: Group
  isAlreadyMember: boolean
  userName: string
}

export default function JoinGroupClient({
  inviteCode,
  group,
  isAlreadyMember,
  userName,
}: JoinGroupClientProps) {
  const [isJoining, setIsJoining] = useState(false)
  const router = useRouter()
  const { toast } = useToast()

  const handleJoinGroup = async () => {
    setIsJoining(true)

    try {
      const response = await fetch('/api/groups/join', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ inviteCode }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Failed to join group')
      }

      if (data.alreadyMember) {
        toast({
          title: 'Already a member',
          description: `You already belong to ${data.group.name}`,
        })
      } else {
        toast({
          title: 'Joined group',
          description: `Added to ${data.group.name}`,
        })
      }

      // Redirect to the group page
      router.push(`/groups/${data.group.id}`)
    } catch (error) {
      console.error('Join group error:', error)
      toast({
        title: 'Error',
        description:
          error instanceof Error ? error.message : 'Failed to join group. Please try again.',
        variant: 'destructive',
      })
    } finally {
      setIsJoining(false)
    }
  }

  const handleGoToGroup = () => {
    router.push(`/groups/${group.id}`)
  }

  if (isAlreadyMember) {
    return (
      <div className="mx-auto mt-10 max-w-md px-4">
        <Card>
          <CardHeader className="space-y-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-primary/25 bg-primary/10 text-primary">
              <CheckCircle className="h-5 w-5" aria-hidden="true" />
            </div>
            <CardTitle className="text-xl">Already a member</CardTitle>
            <CardDescription>
              {userName}, you already belong to {group.name}.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2 rounded-xl border border-border/80 bg-surface p-4">
              <h3 className="text-base font-medium text-foreground">{group.name}</h3>
              {group.description && (
                <p className="text-xs text-muted-foreground">{group.description}</p>
              )}
              <div className="num flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {group._count.members} member{group._count.members !== 1 ? 's' : ''}
                </span>
              </div>
            </div>
            <Button onClick={handleGoToGroup} className="w-full" size="lg">
              Open group
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="mx-auto mt-10 max-w-md px-4">
      <Card>
        <CardHeader className="space-y-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-surface-raised text-primary">
            <Users className="h-5 w-5" aria-hidden="true" />
          </div>
          <CardTitle className="text-xl">Join expense group</CardTitle>
          <CardDescription>
            Accept this invitation to view expenses and record shared splits.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2 rounded-xl border border-border/80 bg-surface p-4">
            <h3 className="text-base font-medium text-foreground">{group.name}</h3>
            {group.description && (
              <p className="text-xs text-muted-foreground">{group.description}</p>
            )}
            <div className="num flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {group._count.members} member{group._count.members !== 1 ? 's' : ''}
              </span>
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-border/70 bg-surface p-3.5 text-xs text-muted-foreground">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <p>
              Joining gives you access to this group’s shared expenses, net balances, and settlement
              history.
            </p>
          </div>

          <Button onClick={handleJoinGroup} disabled={isJoining} className="w-full" size="lg">
            {isJoining ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Joining...</span>
              </>
            ) : (
              <span>Join {group.name}</span>
            )}
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
