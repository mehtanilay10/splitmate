import { Metadata } from 'next'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { notFound, redirect } from 'next/navigation'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { AlertCircle, Home } from 'lucide-react'
import Link from 'next/link'
import JoinGroupClient from './JoinGroupClient'

type PageProps = {
  params: Promise<{ inviteCode: string }>
}

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: 'Join Group - SplitMate',
    description: 'Join a group on SplitMate',
  }
}

async function resolveInvite(inviteCode: string) {
  const inviteLink = await prisma.inviteLink.findUnique({
    where: { code: inviteCode },
    select: {
      expiresAt: true,
      revokedAt: true,
      group: {
        select: {
          id: true,
          name: true,
          description: true,
          _count: {
            select: { members: true },
          },
        },
      },
    },
  })

  if (inviteLink) {
    if (inviteLink.revokedAt) {
      return { status: 'revoked' as const }
    }
    if (inviteLink.expiresAt && inviteLink.expiresAt < new Date()) {
      return { status: 'expired' as const }
    }
    return { status: 'valid' as const, group: inviteLink.group }
  }

  const group = await prisma.group.findUnique({
    where: { inviteCode },
    select: {
      id: true,
      name: true,
      description: true,
      _count: {
        select: { members: true },
      },
    },
  })

  if (!group) {
    return { status: 'not_found' as const }
  }

  return { status: 'valid' as const, group }
}

async function checkMembership(groupId: string, userId: string) {
  const membership = await prisma.groupMember.findUnique({
    where: {
      userId_groupId: {
        userId,
        groupId,
      },
    },
  })
  return !!membership
}

export default async function JoinGroupPage({ params }: PageProps) {
  const { inviteCode } = await params
  const session = await auth()

  // Redirect to sign-in if not authenticated
  if (!session?.user?.id) {
    redirect(`/public/auth/signin?callbackUrl=${encodeURIComponent(`/join/${inviteCode}`)}`)
  }

  const resolved = await resolveInvite(inviteCode)

  if (resolved.status === 'not_found') {
    notFound()
  }

  if (resolved.status === 'expired' || resolved.status === 'revoked') {
    return (
      <div className="container mx-auto mt-8 max-w-md p-4">
        <Card>
          <CardHeader className="text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-destructive/15">
              <AlertCircle className="h-8 w-8 text-destructive" />
            </div>
            <CardTitle className="text-xl text-destructive">
              {resolved.status === 'expired' ? 'Invite Link Expired' : 'Invite Link Revoked'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-center">
            <p className="text-sm text-muted-foreground">
              {resolved.status === 'expired'
                ? 'This invitation link has expired. Ask a group admin or owner to generate a new invite link.'
                : 'This invitation link has been revoked and is no longer active.'}
            </p>
            <Button asChild className="w-full" variant="default">
              <Link href="/dashboard">
                <Home className="mr-2 h-4 w-4" />
                Back to Dashboard
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  const isAlreadyMember = await checkMembership(resolved.group.id, session.user.id)

  return (
    <JoinGroupClient
      inviteCode={inviteCode}
      group={resolved.group}
      isAlreadyMember={isAlreadyMember}
      userName={session.user.name || session.user.email || 'You'}
    />
  )
}
