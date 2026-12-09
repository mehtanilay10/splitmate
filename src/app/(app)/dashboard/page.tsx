import { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { getBulkGroupMemberBalances, computeSuggestedTransfers } from '@/lib/balances'
import { formatCurrency, buildUpiPayLink } from '@/lib/utils'
import { DEFAULT_GROUP_CURRENCY, DEFAULT_GROUP_ICON } from '@/lib/group-icons'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { CreateGroupDialog } from '@/components/groups/create-group-dialog'
import AddExpenseDialog from '@/components/expenses/add-expense-dialog'
import { RecentTransactionsList } from '@/components/dashboard/recent-transactions-list'
import { GroupIcon } from '@/components/group-icon'
import {
  Plus,
  Users,
  ArrowRight,
  Receipt,
  CheckCircle2,
  ArrowUpRight,
  Wallet,
  TrendingUp,
  TrendingDown,
  Layers,
  Smartphone,
} from 'lucide-react'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Dashboard — SplitMate',
  description: 'Overview of your groups, expenses, and net balances',
}

function getInitials(name: string | null | undefined): string {
  if (!name) return '?'
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
}

export default async function DashboardPage() {
  const session = await auth()
  if (!session?.user?.id) {
    redirect('/public/auth/signin')
  }

  const userId = session.user.id

  const [groups, recentExpenses, recentSettlements] = await Promise.all([
    prisma.group.findMany({
      where: {
        members: { some: { userId } },
      },
      select: {
        id: true,
        name: true,
        description: true,
        currency: true,
        simplifyDebts: true,
        iconEmoji: true,
        iconColor: true,
        members: {
          select: {
            id: true,
            userId: true,
            user: {
              select: { id: true, name: true, email: true, image: true },
            },
          },
        },
        offlineUsers: {
          where: { boundUserId: null },
          select: { id: true, name: true, boundUserId: true },
        },
        _count: {
          select: { members: true, expenses: true },
        },
      },
      orderBy: { updatedAt: 'desc' },
    }),
    prisma.expense.findMany({
      where: {
        group: {
          members: { some: { userId } },
        },
      },
      select: {
        id: true,
        description: true,
        category: true,
        amount: true,
        currency: true,
        date: true,
        group: { select: { id: true, name: true, iconEmoji: true, iconColor: true } },
        paidBy: { select: { id: true, name: true, email: true, image: true } },
        paidByOfflineUser: { select: { id: true, name: true, boundUserId: true } },
        participants: {
          where: {
            OR: [{ userId }, { offlineUser: { boundUserId: userId } }],
          },
          select: { owedAmount: true },
        },
      },
      orderBy: { date: 'desc' },
      take: 6,
    }),
    prisma.settlement.findMany({
      where: {
        group: {
          members: { some: { userId } },
        },
      },
      select: {
        id: true,
        amount: true,
        method: true,
        date: true,
        group: {
          select: { id: true, name: true, currency: true, iconEmoji: true, iconColor: true },
        },
        fromUser: { select: { id: true, name: true, email: true, image: true } },
        toUser: { select: { id: true, name: true, email: true, image: true } },
        fromOfflineUser: { select: { id: true, name: true, boundUserId: true } },
        toOfflineUser: { select: { id: true, name: true, boundUserId: true } },
      },
      orderBy: { date: 'desc' },
      take: 6,
    }),
  ])

  const bulkBalances = await getBulkGroupMemberBalances(groups.map((g) => g.id)).catch(
    () => new Map()
  )

  const groupMetrics = groups.map((group) => {
    const balances = bulkBalances.get(group.id) ?? []
    const transfers = computeSuggestedTransfers(group.simplifyDebts, balances)
    const myBalance = balances.find((b) => b.userId === userId)?.netBalance ?? 0
    const userImageById = new Map<string, string | null>()
    for (const b of balances) {
      userImageById.set(b.userId, b.userImage ?? null)
    }
    return {
      group,
      myBalance,
      userTransfers: transfers
        .filter((t) => t.fromUserId === userId || t.toUserId === userId)
        .map((t) => ({
          ...t,
          fromUserImage: userImageById.get(t.fromUserId) ?? null,
          toUserImage: userImageById.get(t.toUserId) ?? null,
          groupId: group.id,
          groupName: group.name,
          groupIconEmoji: group.iconEmoji,
          groupIconColor: group.iconColor,
          currency: group.currency || DEFAULT_GROUP_CURRENCY,
        })),
    }
  })

  const totalGroups = groups.length
  const currencyTotalsMap = new Map<
    string,
    { currency: string; net: number; toReceive: number; owe: number }
  >()

  for (const gm of groupMetrics) {
    const cur = gm.group.currency || DEFAULT_GROUP_CURRENCY
    const entry = currencyTotalsMap.get(cur) ?? {
      currency: cur,
      net: 0,
      toReceive: 0,
      owe: 0,
    }
    entry.net += gm.myBalance
    if (gm.myBalance > 0.005) entry.toReceive += gm.myBalance
    if (gm.myBalance < -0.005) entry.owe += Math.abs(gm.myBalance)
    currencyTotalsMap.set(cur, entry)
  }

  const fallbackCurrency = groups[0]?.currency || DEFAULT_GROUP_CURRENCY
  const round2 = (n: number) => Math.round(n * 100) / 100

  const currencyEntries = Array.from(currencyTotalsMap.values()).map((c) => ({
    currency: c.currency,
    net: round2(c.net),
    toReceive: round2(c.toReceive),
    owe: round2(c.owe),
  }))

  const netList = currencyEntries
    .filter((c) => Math.abs(c.net) > 0.005)
    .sort((a, b) => Math.abs(b.net) - Math.abs(a.net))
  const primaryNet = netList[0] ?? {
    currency: currencyEntries[0]?.currency ?? fallbackCurrency,
    net: 0,
  }
  const extraNets = netList.slice(1)

  const receiveList = currencyEntries
    .filter((c) => c.toReceive > 0.005)
    .sort((a, b) => b.toReceive - a.toReceive)
  const primaryReceive = receiveList[0] ?? {
    currency: currencyEntries[0]?.currency ?? fallbackCurrency,
    toReceive: 0,
  }
  const extraReceives = receiveList.slice(1)

  const oweList = currencyEntries.filter((c) => c.owe > 0.005).sort((a, b) => b.owe - a.owe)
  const primaryOwe = oweList[0] ?? {
    currency: currencyEntries[0]?.currency ?? fallbackCurrency,
    owe: 0,
  }
  const extraOwes = oweList.slice(1)

  const allSuggestions = groupMetrics.flatMap((gm) => gm.userTransfers)

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <h1 className="text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
          Expense overview
        </h1>

        <div className="flex flex-wrap items-center gap-2">
          <CreateGroupDialog>
            <Button variant="outline" size="sm" className="min-h-10">
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New group</span>
            </Button>
          </CreateGroupDialog>

          {groups.length > 0 && (
            <AddExpenseDialog
              groups={groups.map((group) => ({
                id: group.id,
                name: group.name,
                currency: group.currency || DEFAULT_GROUP_CURRENCY,
                members: group.members.map((m) => ({
                  id: m.id,
                  userId: m.userId,
                  user: m.user,
                })),
                offlineUsers: group.offlineUsers,
              }))}
              currentUserId={userId}
            />
          )}
        </div>
      </div>

      {/* Architectural 1px-divided KPI strip */}
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
        <div className="bg-card p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-muted-foreground">Net balance</p>
            <Wallet
              className="h-7 w-7 text-muted-foreground"
              strokeWidth={1.5}
              aria-hidden="true"
            />
          </div>
          <p
            className={`num mt-2 font-mono text-2xl font-medium ${
              primaryNet.net > 0.005
                ? 'text-primary'
                : primaryNet.net < -0.005
                  ? 'text-destructive'
                  : 'text-foreground'
            }`}
          >
            {primaryNet.net > 0.005 ? '+' : ''}
            {formatCurrency(primaryNet.net, primaryNet.currency)}
          </p>
          {extraNets.length > 0 && (
            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
              {extraNets.map((item) => (
                <span
                  key={item.currency}
                  className={`num font-mono text-xs font-medium ${
                    item.net > 0.005 ? 'text-primary' : 'text-destructive'
                  }`}
                >
                  {item.net > 0.005 ? '+' : ''}
                  {formatCurrency(item.net, item.currency)}
                </span>
              ))}
            </div>
          )}
          <p className="mt-1 text-xs text-muted-foreground">
            {netList.length === 0
              ? 'All groups settled'
              : extraNets.length > 0
                ? 'Net across currencies'
                : primaryNet.net > 0
                  ? 'Net receivable across groups'
                  : 'Net payable across groups'}
          </p>
        </div>

        <div className="bg-card p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-muted-foreground">You receive</p>
            <TrendingUp className="h-7 w-7 text-primary/80" strokeWidth={1.5} aria-hidden="true" />
          </div>
          <p className="num mt-2 font-mono text-2xl font-medium text-primary">
            {formatCurrency(primaryReceive.toReceive, primaryReceive.currency)}
          </p>
          {extraReceives.length > 0 && (
            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
              {extraReceives.map((item) => (
                <span
                  key={item.currency}
                  className="num font-mono text-xs font-medium text-primary"
                >
                  +{formatCurrency(item.toReceive, item.currency)}
                </span>
              ))}
            </div>
          )}
          <p className="mt-1 text-xs text-muted-foreground">
            {receiveList.length === 0 ? 'No pending inflows' : 'Owed by group members'}
          </p>
        </div>

        <div className="bg-card p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-muted-foreground">You owe</p>
            <TrendingDown
              className="h-7 w-7 text-destructive/80"
              strokeWidth={1.5}
              aria-hidden="true"
            />
          </div>
          <p className="num mt-2 font-mono text-2xl font-medium text-destructive">
            {formatCurrency(primaryOwe.owe, primaryOwe.currency)}
          </p>
          {extraOwes.length > 0 && (
            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
              {extraOwes.map((item) => (
                <span
                  key={item.currency}
                  className="num font-mono text-xs font-medium text-destructive"
                >
                  {formatCurrency(item.owe, item.currency)}
                </span>
              ))}
            </div>
          )}
          <p className="mt-1 text-xs text-muted-foreground">
            {oweList.length === 0 ? 'Nothing outstanding' : 'Across unsettled groups'}
          </p>
        </div>

        <div className="bg-card p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-muted-foreground">Active groups</p>
            <Layers
              className="h-7 w-7 text-muted-foreground"
              strokeWidth={1.5}
              aria-hidden="true"
            />
          </div>
          <p className="num mt-2 font-mono text-2xl font-medium text-foreground">{totalGroups}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {allSuggestions.length === 0
              ? 'Zero pending settlements'
              : `${allSuggestions.length} suggested transfer${allSuggestions.length === 1 ? '' : 's'}`}
          </p>
        </div>
      </div>

      {/* Asymmetric 7/5 split workspace */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          {/* Groups */}
          <section className="rounded-xl border border-border bg-card">
            <div className="flex items-center justify-between rounded-t-xl border-b border-border/80 bg-card-header px-5 py-4">
              <div>
                <h2 className="text-base font-medium text-foreground">Groups</h2>
                <p className="text-xs text-muted-foreground">Your current net position per group</p>
              </div>
              <Button variant="outline" size="sm" asChild className="bg-card hover:bg-accent">
                <Link href="/groups">
                  <span>View all</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Button>
            </div>

            {groupMetrics.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-surface text-muted-foreground">
                  <Users className="h-4 w-4" aria-hidden="true" />
                </div>
                <p className="mt-3 text-sm font-medium text-foreground">No groups yet</p>
                <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                  Create a shared group to begin logging expenses and calculating settlements.
                </p>
                <div className="mt-4">
                  <CreateGroupDialog>
                    <Button size="sm">Create first group</Button>
                  </CreateGroupDialog>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-border/70">
                {groupMetrics.slice(0, 6).map(({ group, myBalance }) => {
                  const groupCurrency = group.currency || DEFAULT_GROUP_CURRENCY
                  return (
                    <Link
                      key={group.id}
                      href={`/groups/${group.id}`}
                      className="flex items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-surface-raised/60"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border text-foreground"
                          style={{ backgroundColor: group.iconColor || undefined }}
                        >
                          <GroupIcon
                            name={group.iconEmoji || DEFAULT_GROUP_ICON}
                            className="h-4 w-4"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">
                            {group.name}
                          </p>
                          <p className="num mt-0.5 font-mono text-xs text-muted-foreground">
                            {group._count.members} member{group._count.members === 1 ? '' : 's'} ·{' '}
                            {group._count.expenses} expense{group._count.expenses === 1 ? '' : 's'}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`num shrink-0 font-mono text-sm font-medium ${
                          myBalance > 0.005
                            ? 'text-primary'
                            : myBalance < -0.005
                              ? 'text-destructive'
                              : 'text-muted-foreground'
                        }`}
                      >
                        {myBalance > 0.005
                          ? `+${formatCurrency(myBalance, groupCurrency)}`
                          : myBalance < -0.005
                            ? formatCurrency(myBalance, groupCurrency)
                            : 'Settled'}
                      </span>
                    </Link>
                  )
                })}
              </div>
            )}
          </section>

          {/* Recent transaction */}
          <section className="rounded-xl border border-border bg-card">
            <div className="flex items-center justify-between rounded-t-xl border-b border-border/80 bg-card-header px-5 py-4">
              <div>
                <h2 className="text-base font-medium text-foreground">Recent transaction</h2>
                <p className="text-xs text-muted-foreground">
                  Latest expenses and settlements across your groups
                </p>
              </div>
              <Button variant="outline" size="sm" asChild className="bg-card hover:bg-accent">
                <Link href="/transactions">
                  <span>View all</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Button>
            </div>

            {recentExpenses.length === 0 && recentSettlements.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-surface text-muted-foreground">
                  <Receipt className="h-4 w-4" aria-hidden="true" />
                </div>
                <p className="mt-3 text-sm font-medium text-foreground">No transactions recorded</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Add an expense or record a settlement inside any group to see activity here.
                </p>
              </div>
            ) : (
              <RecentTransactionsList
                items={[
                  ...recentExpenses.map((expense) => {
                    const userShare = expense.participants.reduce(
                      (sum, p) => sum + Number(p.owedAmount),
                      0
                    )
                    const payerName = expense.paidByOfflineUser
                      ? `${expense.paidByOfflineUser.name}${
                          expense.paidByOfflineUser.boundUserId === userId ? ' (You)' : ''
                        }`
                      : expense.paidBy?.id === userId
                        ? 'You'
                        : expense.paidBy?.name || 'Unknown'

                    const rawPayerName = expense.paidByOfflineUser
                      ? expense.paidByOfflineUser.name
                      : expense.paidBy?.name || 'Unknown'

                    return {
                      id: expense.id,
                      kind: 'expense' as const,
                      description: expense.description,
                      amount: Number(expense.amount),
                      currency: expense.currency,
                      date: expense.date.toISOString(),
                      groupName: expense.group.name,
                      groupIconEmoji: expense.group.iconEmoji || DEFAULT_GROUP_ICON,
                      groupIconColor: expense.group.iconColor,
                      payerName,
                      rawPayerName,
                      payerImage: expense.paidBy?.image || null,
                      userShare,
                    }
                  }),
                  ...recentSettlements.map((s) => {
                    const fromName = s.fromOfflineUser
                      ? `${s.fromOfflineUser.name}${
                          s.fromOfflineUser.boundUserId === userId ? ' (You)' : ''
                        }`
                      : s.fromUser?.id === userId
                        ? 'You'
                        : s.fromUser?.name || 'Unknown'
                    const toName = s.toOfflineUser
                      ? `${s.toOfflineUser.name}${
                          s.toOfflineUser.boundUserId === userId ? ' (You)' : ''
                        }`
                      : s.toUser?.id === userId
                        ? 'You'
                        : s.toUser?.name || 'Unknown'
                    const rawFromName = s.fromOfflineUser
                      ? s.fromOfflineUser.name
                      : s.fromUser?.name || 'Unknown'

                    return {
                      id: s.id,
                      kind: 'settlement' as const,
                      description: `${fromName} → ${toName}`,
                      subtitle: `${fromName} settled ${toName}`,
                      method: s.method,
                      amount: Number(s.amount),
                      currency: s.group.currency || DEFAULT_GROUP_CURRENCY,
                      date: s.date.toISOString(),
                      groupName: s.group.name,
                      groupIconEmoji: s.group.iconEmoji || DEFAULT_GROUP_ICON,
                      groupIconColor: s.group.iconColor,
                      payerName: fromName,
                      rawPayerName: rawFromName,
                      payerImage: s.fromUser?.image || null,
                      userShare: 0,
                    }
                  }),
                ]
                  .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                  .slice(0, 6)}
              />
            )}
          </section>
        </div>

        {/* Right rail: Settlement Suggestions */}
        <div className="lg:col-span-5">
          <section className="rounded-xl border border-border bg-card">
            <div className="rounded-t-xl border-b border-border/80 bg-card-header px-5 py-4">
              <h2 className="text-base font-medium text-foreground">Suggested settlements</h2>
              <p className="text-xs text-muted-foreground">Minimum transfers involving you</p>
            </div>

            {allSuggestions.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-primary/25 bg-primary/10 text-primary">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                </div>
                <p className="mt-3 text-sm font-medium text-foreground">
                  {totalGroups === 0 ? 'No active groups' : 'All balances settled'}
                </p>
                <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                  {totalGroups === 0
                    ? 'Join via an invite link or create a group to track payouts.'
                    : 'No pending transfers involve your account right now.'}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border/70">
                {allSuggestions.slice(0, 8).map((t, idx) => {
                  const isPaying = t.fromUserId === userId
                  const canPayViaUpi =
                    isPaying &&
                    t.currency === 'INR' &&
                    !t.toIsOffline &&
                    Boolean(t.toUserUpiId) &&
                    t.amount > 0
                  return (
                    <div
                      key={`${t.groupId}-${t.fromUserId}-${t.toUserId}-${idx}`}
                      className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-surface-raised/60"
                    >
                      <Link
                        href={`/groups/${t.groupId}?tab=balances`}
                        className="min-w-0 flex-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <div className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-foreground">
                          <Avatar className="h-5 w-5 border border-border/60">
                            <AvatarImage src={t.fromUserImage || undefined} />
                            <AvatarFallback className="text-[9px] font-medium">
                              {getInitials(t.fromUserName)}
                            </AvatarFallback>
                          </Avatar>
                          <span>{isPaying ? 'You' : t.fromUserName}</span>
                          <ArrowRight
                            className="h-3.5 w-3.5 text-muted-foreground"
                            strokeWidth={1.5}
                            aria-hidden="true"
                          />
                          <Avatar className="h-5 w-5 border border-border/60">
                            <AvatarImage src={t.toUserImage || undefined} />
                            <AvatarFallback className="text-[9px] font-medium">
                              {getInitials(t.toUserName)}
                            </AvatarFallback>
                          </Avatar>
                          <span>{t.toUserId === userId ? 'You' : t.toUserName}</span>
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                          <span
                            className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-border/70"
                            style={{ backgroundColor: t.groupIconColor || undefined }}
                          >
                            <GroupIcon
                              name={t.groupIconEmoji || DEFAULT_GROUP_ICON}
                              className="h-2.5 w-2.5"
                            />
                          </span>
                          <span className="truncate">{t.groupName}</span>
                        </div>
                      </Link>
                      <div className="flex shrink-0 items-center gap-2.5">
                        {canPayViaUpi && t.toUserUpiId && (
                          <Button size="sm" variant="outline" asChild className="h-8 text-xs">
                            <a
                              href={buildUpiPayLink({
                                upiId: t.toUserUpiId,
                                payeeName: t.toUserName,
                                amount: t.amount,
                                note: 'SplitMate settlement',
                              })}
                            >
                              <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Pay via UPI</span>
                            </a>
                          </Button>
                        )}
                        <span
                          className={`num font-mono text-sm font-medium ${
                            isPaying ? 'text-destructive' : 'text-primary'
                          }`}
                        >
                          {isPaying ? '-' : '+'}
                          {formatCurrency(t.amount, t.currency)}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
