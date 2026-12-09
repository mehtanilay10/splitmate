'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Share, RefreshCw } from 'lucide-react'
import { CopyInviteLinkButton } from '@/components/groups/copy-invite-link-button'
import { useToast } from '@/hooks/use-toast'

interface InviteLinkCardProps {
  groupId: string
  initialInviteLink: string
  expiresAt?: string | null
  canRegenerate: boolean
}

export function InviteLinkCard({
  groupId,
  initialInviteLink,
  expiresAt,
  canRegenerate,
}: InviteLinkCardProps) {
  const [inviteLink, setInviteLink] = useState(initialInviteLink)
  const [expiry, setExpiry] = useState<string | null | undefined>(expiresAt)
  const [isRegenerating, setIsRegenerating] = useState(false)
  const router = useRouter()
  const { toast } = useToast()

  const handleRegenerate = async () => {
    setIsRegenerating(true)
    try {
      const res = await fetch(`/api/groups/${groupId}/invite`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expiresInDays: 7 }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to regenerate link')

      const origin = typeof window !== 'undefined' ? window.location.origin : ''
      setInviteLink(`${origin}/join/${data.code}`)
      setExpiry(data.expiresAt)
      toast({
        title: 'Invite link regenerated',
        description: 'Previous invite links have been revoked. New link expires in 7 days.',
      })
      router.refresh()
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to regenerate invite link',
        variant: 'destructive',
      })
    } finally {
      setIsRegenerating(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Share className="h-5 w-5" />
          Invite Others
        </CardTitle>
        <CardDescription>
          Share this link with others to invite them to join your group
          {expiry ? ` (expires ${new Date(expiry).toLocaleDateString()})` : ''}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex-1 break-all rounded-md bg-muted p-3 font-mono text-xs sm:text-sm">
            {inviteLink}
          </div>
          <div className="flex shrink-0 gap-2">
            <CopyInviteLinkButton inviteLink={inviteLink} variant="outline" />
            {canRegenerate && (
              <Button variant="outline" onClick={handleRegenerate} disabled={isRegenerating}>
                <RefreshCw className={`mr-2 h-4 w-4 ${isRegenerating ? 'animate-spin' : ''}`} />
                New Link
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
