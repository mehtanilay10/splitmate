'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { UserCheck, Users, Loader2, ArrowRight } from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import { SiteFooter } from '@/components/layout/site-footer'

interface BindClaimClientProps {
  claimCode: string
  offlineUser: {
    id: string
    name: string
  }
  group: {
    id: string
    name: string
  }
  currentUserName: string
}

export default function BindClaimClient({
  claimCode,
  offlineUser,
  group,
  currentUserName,
}: BindClaimClientProps) {
  const [isClaiming, setIsClaiming] = useState(false)
  const router = useRouter()
  const { toast } = useToast()

  const handleClaim = async () => {
    setIsClaiming(true)
    try {
      const res = await fetch('/api/offline-users/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ claimCode }),
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Failed to claim offline identity')
      }

      toast({
        title: 'Profile claimed',
        description: `Linked ${offlineUser.name} in ${group.name} to your account`,
      })

      router.push(`/groups/${group.id}`)
      router.refresh()
    } catch (error) {
      toast({
        title: 'Unable to claim profile',
        description: error instanceof Error ? error.message : 'Something went wrong',
        variant: 'destructive',
      })
    } finally {
      setIsClaiming(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <Card className="w-full max-w-md">
          <CardHeader className="space-y-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-primary/25 bg-primary/10 text-primary">
              <UserCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <CardTitle className="text-xl">Claim Offline Profile</CardTitle>
            <CardDescription>
              Link this offline member profile to your verified SplitMate account ({currentUserName}
              )
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2 rounded-xl border border-border/80 bg-surface p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-base font-medium text-foreground">{offlineUser.name}</span>
                <Badge variant="secondary">Offline profile</Badge>
              </div>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Group: {group.name}</span>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-muted-foreground">
              Once claimed, all past expenses, shares, and settlements recorded for{' '}
              {offlineUser.name} merge permanently into your account balance.
            </p>

            <Button onClick={handleClaim} disabled={isClaiming} className="w-full" size="lg">
              {isClaiming ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Claiming profile...</span>
                </>
              ) : (
                <>
                  <span>Claim and merge balance</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </Button>
          </CardContent>
        </Card>
      </main>
      <SiteFooter />
    </div>
  )
}
