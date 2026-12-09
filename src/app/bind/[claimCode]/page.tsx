import Link from 'next/link'
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { AlertCircle, Home } from 'lucide-react'
import { SiteFooter } from '@/components/layout/site-footer'
import BindClaimClient from './BindClaimClient'

type PageProps = {
  params: Promise<{ claimCode: string }>
}

export default async function BindPage({ params }: PageProps) {
  const { claimCode } = await params
  const session = await auth()

  if (!session?.user?.id) {
    redirect(`/public/auth/signin?callbackUrl=${encodeURIComponent(`/bind/${claimCode}`)}`)
  }

  const claim = await prisma.offlineUserClaim.findUnique({
    where: { claimCode },
    include: {
      offlineUser: {
        include: {
          group: {
            select: { id: true, name: true },
          },
        },
      },
    },
  })

  if (!claim || !claim.offlineUser) {
    return (
      <div className="flex min-h-screen flex-col bg-background">
        <main className="flex flex-1 items-center justify-center p-4">
          <Card className="w-full max-w-md text-center">
            <CardHeader>
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-destructive/15">
                <AlertCircle className="h-7 w-7 text-destructive" />
              </div>
              <CardTitle className="text-xl text-destructive">Invalid Claim Link</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                This claim link is invalid or has already been used. Ask a group admin for a new
                claim link if needed.
              </p>
              <Button asChild className="w-full">
                <Link href="/dashboard">
                  <Home className="mr-2 h-4 w-4" />
                  Back to Dashboard
                </Link>
              </Button>
            </CardContent>
          </Card>
        </main>
        <SiteFooter />
      </div>
    )
  }

  if (claim.expiresAt && claim.expiresAt < new Date()) {
    return (
      <div className="flex min-h-screen flex-col bg-background">
        <main className="flex flex-1 items-center justify-center p-4">
          <Card className="w-full max-w-md text-center">
            <CardHeader>
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-destructive/15">
                <AlertCircle className="h-7 w-7 text-destructive" />
              </div>
              <CardTitle className="text-xl text-destructive">Claim Link Expired</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                This claim link has expired. Ask a group admin or owner to generate a fresh claim
                link.
              </p>
              <Button asChild className="w-full">
                <Link href="/dashboard">
                  <Home className="mr-2 h-4 w-4" />
                  Back to Dashboard
                </Link>
              </Button>
            </CardContent>
          </Card>
        </main>
        <SiteFooter />
      </div>
    )
  }

  if (claim.offlineUser.boundUserId) {
    return (
      <div className="flex min-h-screen flex-col bg-background">
        <main className="flex flex-1 items-center justify-center p-4">
          <Card className="w-full max-w-md text-center">
            <CardHeader>
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-destructive/15">
                <AlertCircle className="h-7 w-7 text-destructive" />
              </div>
              <CardTitle className="text-xl">Already Claimed</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                This offline profile has already been claimed and merged into an account.
              </p>
              <Button asChild className="w-full">
                <Link href="/dashboard">
                  <Home className="mr-2 h-4 w-4" />
                  Back to Dashboard
                </Link>
              </Button>
            </CardContent>
          </Card>
        </main>
        <SiteFooter />
      </div>
    )
  }

  return (
    <BindClaimClient
      claimCode={claimCode}
      offlineUser={{
        id: claim.offlineUser.id,
        name: claim.offlineUser.name,
      }}
      group={claim.offlineUser.group}
      currentUserName={session.user.name || session.user.email || 'You'}
    />
  )
}
