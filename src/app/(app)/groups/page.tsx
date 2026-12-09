import { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { getBulkGroupMemberBalances } from '@/lib/balances'
import { formatCurrency } from '@/lib/utils'
import { DEFAULT_GROUP_CURRENCY, DEFAULT_GROUP_ICON } from '@/lib/group-icons'
import { Button } from '@/components/ui/button'
import { CreateGroupDialog } from '@/components/groups/create-group-dialog'
import { GroupIcon } from '@/components/group-icon'
import { Plus, Users, Receipt, ArrowUpRight } from 'lucide-react'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Groups — SplitMate',
  description: 'Manage your shared expense groups',
}

async function getUserGroups(userId: string) {
  return await prisma.group.findMany({
    where: {
      members: {
        some: {
          userId,
        },
      },
    },
    select: {
      id: true,
      name: true,
      description: true,
      currency: true,
      iconEmoji: true,
      iconColor: true,
      createdAt: true,
      _count: {
        select: {
          members: true,
          expenses: true,
          offlineUsers: true,
        },
      },
    },
    orderBy: {
      updatedAt: 'desc',
    },
  })
}

export default async function GroupsPage() {
  const session = await auth()

  if (!session?.user?.id) {
    redirect('/public/auth/signin')
  }

  const userId = session.user.id
  const groups = await getUserGroups(userId)
  const bulkBalances = await getBulkGroupMemberBalances(groups.map((g) => g.id)).catch(
    () => new Map()
  )

  const groupPositions = groups.map((group) => {
    const balances = bulkBalances.get(group.id) ?? []
    const myBalance = balances.find((b) => b.userId === userId)?.netBalance ?? 0
    return { group, myBalance }
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <h1 className="text-2xl font-medium tracking-tight text-foreground sm:text-3xl">Groups</h1>

        <CreateGroupDialog>
          <Button size="sm" className="w-full sm:w-auto">
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Create group</span>
          </Button>
        </CreateGroupDialog>
      </div>

      {groupPositions.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-card px-6 py-16 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-transparent text-muted-foreground">
            <Users className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-base font-medium text-foreground">No groups yet</h2>
          <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
            Create your first group to start sharing bills with registered members and offline
            participants.
          </p>
          <div className="mt-5">
            <CreateGroupDialog>
              <Button>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Create first group</span>
              </Button>
            </CreateGroupDialog>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {groupPositions.map(({ group, myBalance }) => {
            const iconKey = group.iconEmoji || DEFAULT_GROUP_ICON
            const currency = group.currency || DEFAULT_GROUP_CURRENCY

            return (
              <Link
                key={group.id}
                href={`/groups/${group.id}`}
                className="group flex flex-col justify-between rounded-xl border border-border/80 bg-card p-5 transition-colors hover:border-border hover:bg-surface-raised/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-border"
                        style={{ backgroundColor: group.iconColor || undefined }}
                      >
                        <GroupIcon name={iconKey} className="h-7 w-7" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="truncate text-base font-medium text-foreground transition-colors group-hover:text-primary">
                          {group.name}
                        </h2>
                      </div>
                    </div>

                    <ArrowUpRight
                      className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground"
                      aria-hidden="true"
                    />
                  </div>

                  {group.description && (
                    <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                      {group.description}
                    </p>
                  )}
                </div>

                <div className="mt-5 space-y-3 border-t border-border/60 pt-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Your position</span>
                    <span
                      className={`num font-mono text-sm font-medium ${
                        myBalance > 0.005
                          ? 'text-primary'
                          : myBalance < -0.005
                            ? 'text-destructive'
                            : 'text-muted-foreground'
                      }`}
                    >
                      {myBalance > 0.005
                        ? `+${formatCurrency(myBalance, currency)}`
                        : myBalance < -0.005
                          ? formatCurrency(myBalance, currency)
                          : 'Settled'}
                    </span>
                  </div>

                  <div className="num flex items-center gap-4 font-mono text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      {group._count.members + group._count.offlineUsers} member
                      {group._count.members + group._count.offlineUsers === 1 ? '' : 's'}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
                      {group._count.expenses} expense{group._count.expenses === 1 ? '' : 's'}
                    </span>
                  </div>
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
