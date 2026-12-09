import { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { SettingsClient } from '@/components/settings/settings-client'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Settings - SplitMate',
  description: 'Manage your account settings and preferences',
}

export default async function SettingsPage() {
  const session = await auth()
  if (!session?.user?.id) {
    redirect('/public/auth/signin')
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      image: true,
      upiId: true,
      createdAt: true,
      _count: {
        select: { groupMembers: true },
      },
    },
  })

  if (!user) {
    redirect('/public/auth/signin')
  }

  return (
    <SettingsClient
      user={{
        id: user.id,
        name: user.name,
        email: user.email,
        image: user.image,
        upiId: user.upiId,
        createdAt: user.createdAt.toISOString(),
        groupCount: user._count.groupMembers,
      }}
    />
  )
}
