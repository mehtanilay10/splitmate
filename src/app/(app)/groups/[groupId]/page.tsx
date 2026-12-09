import { cache } from 'react'
import { Metadata } from 'next'
import Link from 'next/link'
import { redirect, notFound } from 'next/navigation'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { formatCurrency, getInviteLink } from '@/lib/utils'
import { DEFAULT_GROUP_CURRENCY, DEFAULT_GROUP_ICON } from '@/lib/group-icons'
import { getGroupMemberBalances, computeSuggestedTransfers } from '@/lib/balances'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { CopyInviteLinkButton } from '@/components/groups/copy-invite-link-button'
import AddOfflineUserButton from '@/components/groups/add-offline-user-button'
import { ClientBalancesWrapper } from '@/components/groups/client-balances-wrapper'
import { ClientTransactionsWrapper } from '@/components/groups/client-transactions-wrapper'
import { GroupSettings } from '@/components/groups/group-settings'
import { GroupMembersCard } from '@/components/groups/group-members-card'
import { InviteLinkCard } from '@/components/groups/invite-link-card'
import OfflineMembersSection from '@/components/groups/OfflineMembersSection'
import { LocalDate } from '@/components/ui/local-date'
import { GroupIcon } from '@/components/group-icon'
import { ArrowLeftRight, Receipt, Settings, Users, PieChart } from 'lucide-react'
import { LazyGroupInsights } from '@/components/groups/lazy-group-insights'

type PageProps = {
  params: Promise<{ groupId: string }>
  searchParams: Promise<{ tab?: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { groupId } = await params
  const session = await auth()

  if (!session?.user?.id) {
    return { title: 'Group — SplitMate' }
  }

  const group = await getGroup(groupId, session.user.id)

  return {
    title: group ? `${group.name} — SplitMate` : 'Group — SplitMate',
    description: group?.description || 'Shared group expense and split details',
  }
}

const getGroup = cache(async function getGroup(groupId: string, userId: string) {
  return await prisma.group.findFirst({
    where: {
      id: groupId,
      members: {
        some: {
          userId,
        },
      },
    },
    include: {
      members: {
        select: {
          id: true,
          userId: true,
          role: true,
          joinedAt: true,
          user: {
            select: { id: true, name: true, email: true, image: true, upiId: true },
          },
        },
        orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }],
      },
      inviteLinks: {
        where: { revokedAt: null },
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: { code: true, expiresAt: true },
      },
      _count: {
        select: { members: true, expenses: true },
      },
    },
  })
})

export default async function GroupDetailPage({ params, searchParams }: PageProps) {
  const [{ groupId }, query] = await Promise.all([params, searchParams])
  const session = await auth()

  if (!session?.user?.id) {
    redirect('/public/auth/signin')
  }

  const group = await getGroup(groupId, session.user.id)

  if (!group) {
    notFound()
  }

  const userId = session.user.id

  const ownerOrAdminMember =
    group.members.find((m) => m.role === 'OWNER') || group.members.find((m) => m.role === 'ADMIN')
  const hasOwner = group.members.some((m) => m.role === 'OWNER')
  const currentUserMember = group.members.find((m) => m.userId === userId)
  const currentUserRole = currentUserMember?.role ?? 'MEMBER'
  const isAdmin = currentUserRole === 'OWNER' || currentUserRole === 'ADMIN'
  const canDeleteGroup = currentUserRole === 'OWNER' || (!hasOwner && currentUserRole === 'ADMIN')
  const activeInvite = group.inviteLinks[0]
  const inviteLink = getInviteLink(activeInvite?.code || group.inviteCode)

  const [balances, offlineUsers] = await Promise.all([
    getGroupMemberBalances(groupId).catch(() => []),
    prisma.offlineUser.findMany({
      where: { groupId, boundUserId: null },
      select: { id: true, name: true, boundUserId: true },
    }),
  ])

  const suggestedTransfers = computeSuggestedTransfers(group.simplifyDebts, balances)

  const myBalance = balances.find((b) => b.userId === userId)?.netBalance ?? 0
  const groupIcon = group.iconEmoji || DEFAULT_GROUP_ICON
  const groupCurrency = group.currency || DEFAULT_GROUP_CURRENCY

  const allowedTabs = ['transactions', 'balances', 'insights', 'members', 'settings']
  const defaultTab = query?.tab && allowedTabs.includes(query.tab) ? query.tab : 'transactions'

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 space-y-2">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Link href="/groups" className="transition-colors hover:text-foreground">
              Groups
            </Link>
            <span>/</span>
            <span className="truncate text-foreground">{group.name}</span>
          </div>

          <div className="flex items-center gap-3.5">
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-border"
              style={{ backgroundColor: group.iconColor || undefined }}
            >
              <GroupIcon name={groupIcon} className="h-7 w-7" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
                {group.name}
              </h1>
              {group.description && (
                <p className="mt-0.5 max-w-2xl text-sm text-muted-foreground">
                  {group.description}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <CopyInviteLinkButton inviteLink={inviteLink} />
          {isAdmin && <AddOfflineUserButton groupId={groupId} />}
        </div>
      </div>

      {/* Group Summary KPI Strip */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border lg:grid-cols-4">
        <div className="bg-card p-4 sm:p-5">
          <p className="text-xs font-medium text-muted-foreground">Your position</p>
          <p
            className={`num mt-1.5 font-mono text-xl font-medium sm:text-2xl ${
              myBalance > 0.005
                ? 'text-primary'
                : myBalance < -0.005
                  ? 'text-destructive'
                  : 'text-foreground'
            }`}
          >
            {myBalance > 0.005 ? '+' : ''}
            {formatCurrency(myBalance, groupCurrency)}
          </p>
        </div>

        <div className="bg-card p-4 sm:p-5">
          <p className="text-xs font-medium text-muted-foreground">Participants</p>
          <p className="num mt-1.5 font-mono text-xl font-medium text-foreground sm:text-2xl">
            {group._count.members + offlineUsers.length}
          </p>
        </div>

        <div className="bg-card p-4 sm:p-5">
          <p className="text-xs font-medium text-muted-foreground">Expenses logged</p>
          <p className="num mt-1.5 font-mono text-xl font-medium text-foreground sm:text-2xl">
            {group._count.expenses}
          </p>
        </div>

        <div className="bg-card p-4 sm:p-5">
          <p className="text-xs font-medium text-muted-foreground">Suggested payouts</p>
          <p className="num mt-1.5 font-mono text-xl font-medium text-foreground sm:text-2xl">
            {suggestedTransfers.length}
          </p>
        </div>
      </div>

      <Tabs defaultValue={defaultTab} className="space-y-6">
        <div className="border-b border-border/80">
          <TabsList className="h-auto w-full justify-start gap-2 overflow-x-auto rounded-none border-0 bg-transparent p-0">
            <TabsTrigger
              value="transactions"
              className="gap-2 rounded-none rounded-t-lg border-b-2 border-transparent px-4 py-2.5 data-[state=active]:border-primary data-[state=active]:bg-surface/60 data-[state=active]:after:hidden"
            >
              <Receipt className="h-4 w-4" aria-hidden="true" />
              <span>Transactions</span>
            </TabsTrigger>
            <TabsTrigger
              value="balances"
              className="gap-2 rounded-none rounded-t-lg border-b-2 border-transparent px-4 py-2.5 data-[state=active]:border-primary data-[state=active]:bg-surface/60 data-[state=active]:after:hidden"
            >
              <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
              <span>Balances</span>
            </TabsTrigger>
            <TabsTrigger
              value="insights"
              className="gap-2 rounded-none rounded-t-lg border-b-2 border-transparent px-4 py-2.5 data-[state=active]:border-primary data-[state=active]:bg-surface/60 data-[state=active]:after:hidden"
            >
              <PieChart className="h-4 w-4" aria-hidden="true" />
              <span>Insights</span>
            </TabsTrigger>
            <TabsTrigger
              value="members"
              className="gap-2 rounded-none rounded-t-lg border-b-2 border-transparent px-4 py-2.5 data-[state=active]:border-primary data-[state=active]:bg-surface/60 data-[state=active]:after:hidden"
            >
              <Users className="h-4 w-4" aria-hidden="true" />
              <span>Members</span>
            </TabsTrigger>
            <TabsTrigger
              value="settings"
              className="gap-2 rounded-none rounded-t-lg border-b-2 border-transparent px-4 py-2.5 data-[state=active]:border-primary data-[state=active]:bg-surface/60 data-[state=active]:after:hidden"
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
              <span>Settings</span>
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="transactions" className="space-y-6">
          <ClientTransactionsWrapper
            groupId={groupId}
            groupCurrency={groupCurrency}
            currentUserId={session.user.id}
            groupMembers={group.members.map((m) => ({
              userId: m.userId,
              userName: m.user.name || 'Member',
              userEmail: '',
              userImage: m.user.image,
              userUpiId: m.user.upiId ?? null,
            }))}
            offlineUsers={offlineUsers}
          />
        </TabsContent>

        <TabsContent value="balances">
          <ClientBalancesWrapper
            groupId={groupId}
            groupCurrency={groupCurrency}
            currentUserId={session.user.id}
            balances={balances}
            suggestedTransfers={suggestedTransfers}
            offlineUsers={offlineUsers}
          />
        </TabsContent>

        <TabsContent value="insights">
          <LazyGroupInsights groupId={groupId} currency={groupCurrency} />
        </TabsContent>

        <TabsContent value="members" className="space-y-6">
          <Card>
            <CardHeader className="border-b border-border/70 pb-4">
              <CardTitle>Members ({group.members.length + offlineUsers.length})</CardTitle>
              <CardDescription>
                Registered group accounts and unbound offline participants
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-6">
              <GroupMembersCard
                groupId={groupId}
                members={group.members}
                currentUserId={userId}
                currentUserRole={currentUserRole}
              />
              <div className="mt-6 border-t border-border/70 pt-6">
                <OfflineMembersSection groupId={groupId} canManage={isAdmin} />
              </div>
            </CardContent>
          </Card>

          <InviteLinkCard
            groupId={groupId}
            initialInviteLink={inviteLink}
            expiresAt={activeInvite?.expiresAt ? activeInvite.expiresAt.toISOString() : null}
            canRegenerate={isAdmin}
          />
        </TabsContent>

        <TabsContent value="settings" className="space-y-6">
          <Card>
            <CardHeader className="border-b border-border/70 pb-4">
              <CardTitle>Group Metadata</CardTitle>
              <CardDescription>Ownership and membership summary</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 pt-5">
              <div className="flex items-center justify-between border-b border-border/60 pb-3 text-sm">
                <span className="text-muted-foreground">{hasOwner ? 'Owner' : 'Admin'}</span>
                <span className="font-medium text-foreground">
                  {ownerOrAdminMember?.user.name || 'Unknown'}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-border/60 pb-3 text-sm">
                <span className="text-muted-foreground">Default currency</span>
                <span className="font-mono text-xs font-medium text-foreground">
                  {groupCurrency}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-border/60 pb-3 text-sm">
                <span className="text-muted-foreground">Created</span>
                <span className="num font-mono text-xs text-foreground">
                  <LocalDate
                    date={group.createdAt.toISOString()}
                    options={{ year: 'numeric', month: 'short', day: '2-digit' }}
                  />
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Registered members</span>
                <span className="num font-mono font-medium text-foreground">
                  {group._count.members}
                </span>
              </div>
            </CardContent>
          </Card>

          <GroupSettings
            groupId={groupId}
            groupName={group.name}
            groupDescription={group.description}
            groupCurrency={groupCurrency}
            groupIconEmoji={groupIcon}
            groupIconColor={group.iconColor}
            simplifyDebts={group.simplifyDebts}
            isAdmin={isAdmin}
            canDelete={canDeleteGroup}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}
