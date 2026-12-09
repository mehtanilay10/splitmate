import { auth } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { AppShell } from '@/components/layout/app-shell'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth()

  if (!session?.user?.id) {
    redirect('/public/auth/signin')
  }

  const initialUnreadCount = await prisma.notification
    .count({
      where: {
        userId: session.user.id,
        isRead: false,
      },
    })
    .catch(() => 0)

  return (
    <AppShell
      user={{
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
        image: session.user.image,
      }}
      initialUnreadCount={initialUnreadCount}
    >
      {children}
    </AppShell>
  )
}
