import { Prisma, PrismaClient } from '@prisma/client'
import { prisma } from './prisma'
export { formatCurrency } from './utils'

export type SplitType = 'equal' | 'percentage' | 'exact' | 'shares'

export interface ParticipantInput {
  userId: string
  shareValue: number
}

export interface CalculateParticipantOwedAmountsInput {
  amount: number
  participants: ParticipantInput[]
  splitType: SplitType
}

export interface ParticipantOwedAmount {
  userId: string
  owedAmount: number
}

export interface GroupMemberBalance {
  userId: string
  userName: string
  userEmail: string
  userImage?: string | null
  userUpiId?: string | null
  isOffline?: boolean
  totalPaid: number
  totalOwed: number
  netBalance: number // positive = owed money, negative = owes money
}

export interface DebtTransfer {
  fromUserId: string
  fromUserName: string
  fromIsOffline?: boolean
  toUserId: string
  toUserName: string
  toIsOffline?: boolean
  toUserUpiId?: string | null
  amount: number
}

function roundCents(value: number): number {
  return Math.round(value * 100)
}

function fromCents(cents: number): number {
  return Math.round(cents) / 100
}

/**
 * Get balance summaries for multiple groups in a fixed 6-query batch.
 * Bound offline users' expenses, shares, and settlements are merged into their boundUserId.
 */
export async function getBulkGroupMemberBalances(
  groupIds: string[],
  db: Prisma.TransactionClient | PrismaClient = prisma
): Promise<Map<string, GroupMemberBalance[]>> {
  const uniqueIds = Array.from(new Set(groupIds))
  const resultMap = new Map<string, GroupMemberBalance[]>()
  if (uniqueIds.length === 0) {
    return resultMap
  }

  for (const id of uniqueIds) {
    resultMap.set(id, [])
  }

  const [
    groupMembers,
    offlineUsers,
    expenseAggregates,
    userParticipantAggregates,
    offlineParticipantAggregates,
    settlementAggregates,
  ] = await Promise.all([
    db.groupMember.findMany({
      where: { groupId: { in: uniqueIds } },
      select: {
        groupId: true,
        userId: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            image: true,
            upiId: true,
          },
        },
      },
    }),

    db.offlineUser.findMany({
      where: { groupId: { in: uniqueIds } },
      select: {
        id: true,
        groupId: true,
        name: true,
        boundUserId: true,
      },
    }),

    db.expense.groupBy({
      by: ['groupId', 'paidById', 'paidByOfflineUserId'],
      where: { groupId: { in: uniqueIds } },
      _sum: { amount: true },
    }),

    db.$queryRaw<Array<{ groupId: string; userId: string; owedAmount: number }>>(
      Prisma.sql`
        SELECT e.group_id AS "groupId",
               ep.user_id AS "userId",
               SUM(ep.owed_amount)::double precision AS "owedAmount"
        FROM expense_participants ep
        INNER JOIN expenses e ON ep.expense_id = e.id
        WHERE e.group_id IN (${Prisma.join(uniqueIds)})
          AND ep.user_id IS NOT NULL
        GROUP BY e.group_id, ep.user_id
      `
    ),

    db.$queryRaw<Array<{ groupId: string; offlineUserId: string; owedAmount: number }>>(
      Prisma.sql`
        SELECT e.group_id AS "groupId",
               ep.offline_user_id AS "offlineUserId",
               SUM(ep.owed_amount)::double precision AS "owedAmount"
        FROM expense_participants ep
        INNER JOIN expenses e ON ep.expense_id = e.id
        WHERE e.group_id IN (${Prisma.join(uniqueIds)})
          AND ep.offline_user_id IS NOT NULL
          AND ep.user_id IS NULL
        GROUP BY e.group_id, ep.offline_user_id
      `
    ),

    db.settlement.groupBy({
      by: ['groupId', 'fromUserId', 'toUserId', 'fromOfflineUserId', 'toOfflineUserId'],
      where: { groupId: { in: uniqueIds } },
      _sum: { amount: true },
    }),
  ])

  const membersByGroup = new Map<string, typeof groupMembers>()
  for (const m of groupMembers) {
    const arr = membersByGroup.get(m.groupId)
    if (arr) arr.push(m)
    else membersByGroup.set(m.groupId, [m])
  }

  const offlineByGroup = new Map<string, typeof offlineUsers>()
  for (const o of offlineUsers) {
    const arr = offlineByGroup.get(o.groupId)
    if (arr) arr.push(o)
    else offlineByGroup.set(o.groupId, [o])
  }

  const expByGroup = new Map<string, typeof expenseAggregates>()
  for (const agg of expenseAggregates) {
    const arr = expByGroup.get(agg.groupId)
    if (arr) arr.push(agg)
    else expByGroup.set(agg.groupId, [agg])
  }

  const userPartByGroup = new Map<string, typeof userParticipantAggregates>()
  for (const agg of userParticipantAggregates) {
    const arr = userPartByGroup.get(agg.groupId)
    if (arr) arr.push(agg)
    else userPartByGroup.set(agg.groupId, [agg])
  }

  const offPartByGroup = new Map<string, typeof offlineParticipantAggregates>()
  for (const agg of offlineParticipantAggregates) {
    const arr = offPartByGroup.get(agg.groupId)
    if (arr) arr.push(agg)
    else offPartByGroup.set(agg.groupId, [agg])
  }

  const settleByGroup = new Map<string, typeof settlementAggregates>()
  for (const agg of settlementAggregates) {
    const arr = settleByGroup.get(agg.groupId)
    if (arr) arr.push(agg)
    else settleByGroup.set(agg.groupId, [agg])
  }

  for (const groupId of uniqueIds) {
    const gMembers = membersByGroup.get(groupId) || []
    const gOffline = offlineByGroup.get(groupId) || []
    const gExp = expByGroup.get(groupId) || []
    const gUserPart = userPartByGroup.get(groupId) || []
    const gOffPart = offPartByGroup.get(groupId) || []
    const gSettle = settleByGroup.get(groupId) || []

    const offlineMap = new Map(gOffline.map((o) => [o.id, o]))
    const memberUserIds = new Set(gMembers.map((m) => m.userId))

    const resolveEntityId = (
      userId?: string | null,
      offlineUserId?: string | null
    ): string | null => {
      if (userId) return userId
      if (offlineUserId) {
        const off = offlineMap.get(offlineUserId)
        if (off?.boundUserId && memberUserIds.has(off.boundUserId)) {
          return off.boundUserId
        }
        return offlineUserId
      }
      return null
    }

    const totalPaidCents = new Map<string, number>()
    const totalOwedCents = new Map<string, number>()
    const settlementsReceivedCents = new Map<string, number>()
    const settlementsPaidCents = new Map<string, number>()

    const addCents = (map: Map<string, number>, key: string | null, amountNum: number) => {
      if (!key || !amountNum) return
      map.set(key, (map.get(key) || 0) + roundCents(amountNum))
    }

    for (const agg of gExp) {
      const amt = agg._sum.amount ? Number(agg._sum.amount) : 0
      const payerKey = agg.paidByOfflineUserId
        ? resolveEntityId(null, agg.paidByOfflineUserId)
        : resolveEntityId(agg.paidById, null)
      addCents(totalPaidCents, payerKey, amt)
    }

    for (const agg of gUserPart) {
      addCents(totalOwedCents, agg.userId, Number(agg.owedAmount) || 0)
    }

    for (const agg of gOffPart) {
      const key = resolveEntityId(null, agg.offlineUserId)
      addCents(totalOwedCents, key, Number(agg.owedAmount) || 0)
    }

    for (const agg of gSettle) {
      const amt = agg._sum.amount ? Number(agg._sum.amount) : 0
      const fromKey = resolveEntityId(agg.fromUserId, agg.fromOfflineUserId)
      const toKey = resolveEntityId(agg.toUserId, agg.toOfflineUserId)
      addCents(settlementsPaidCents, fromKey, amt)
      addCents(settlementsReceivedCents, toKey, amt)
    }

    const realBalances: GroupMemberBalance[] = gMembers.map((member) => {
      const userId = member.userId
      const paidCents = totalPaidCents.get(userId) || 0
      const owedCents = totalOwedCents.get(userId) || 0
      const recCents = settlementsReceivedCents.get(userId) || 0
      const sentCents = settlementsPaidCents.get(userId) || 0
      const netCents = paidCents - owedCents + sentCents - recCents

      return {
        userId,
        userName: member.user.name || 'Unknown',
        userEmail: member.user.email,
        userImage: member.user.image,
        userUpiId: member.user.upiId ?? null,
        isOffline: false,
        totalPaid: fromCents(paidCents),
        totalOwed: fromCents(owedCents),
        netBalance: fromCents(netCents),
      }
    })

    const offlineBalances: GroupMemberBalance[] = gOffline
      .filter((o) => !o.boundUserId)
      .map((o) => {
        const paidCents = totalPaidCents.get(o.id) || 0
        const owedCents = totalOwedCents.get(o.id) || 0
        const recCents = settlementsReceivedCents.get(o.id) || 0
        const sentCents = settlementsPaidCents.get(o.id) || 0
        const netCents = paidCents - owedCents + sentCents - recCents

        return {
          userId: o.id,
          userName: o.name,
          userEmail: '',
          userImage: undefined,
          isOffline: true,
          totalPaid: fromCents(paidCents),
          totalOwed: fromCents(owedCents),
          netBalance: fromCents(netCents),
        }
      })

    resultMap.set(
      groupId,
      realBalances.concat(offlineBalances).sort((a, b) => b.netBalance - a.netBalance)
    )
  }

  return resultMap
}

/**
 * Get balance summary for all members (real + unbound offline) in a group.
 * Bound offline users' expenses, shares, and settlements are merged into their boundUserId.
 */
export async function getGroupMemberBalances(
  groupId: string,
  db: Prisma.TransactionClient | PrismaClient = prisma
): Promise<GroupMemberBalance[]> {
  const map = await getBulkGroupMemberBalances([groupId], db)
  return map.get(groupId) || []
}

/**
 * Compute suggested transfers directly from precomputed balances.
 */
export function computeSuggestedTransfers(
  simplifyDebts: boolean,
  balances: GroupMemberBalance[]
): DebtTransfer[] {
  return simplifyDebts ? simplifyGroupDebts(balances) : getDirectTransfers(balances)
}

/**
 * Get suggested transfers for a group
 * If simplifyDebts is enabled, returns simplified transfers
 * Otherwise returns direct transfers between all creditors and debtors
 */
export async function getGroupSuggestedTransfers(
  groupId: string,
  precomputedBalances?: GroupMemberBalance[]
): Promise<DebtTransfer[]> {
  const group = await prisma.group.findUnique({
    where: { id: groupId },
    select: { simplifyDebts: true },
  })

  if (!group) return []

  const balances = precomputedBalances ?? (await getGroupMemberBalances(groupId))
  return computeSuggestedTransfers(group.simplifyDebts, balances)
}

/**
 * Generate direct transfers without simplification
 * Each debtor pays creditors proportionally based on net balance
 */
export function getDirectTransfers(balances: GroupMemberBalance[]): DebtTransfer[] {
  const creditors = balances.filter((b) => roundCents(b.netBalance) > 0)
  const debtors = balances.filter((b) => roundCents(b.netBalance) < 0)
  const transfers: DebtTransfer[] = []

  const totalCreditCents = creditors.reduce((sum, c) => sum + roundCents(c.netBalance), 0)
  if (totalCreditCents <= 0) return []

  debtors.forEach((debtor) => {
    const debtCents = Math.abs(roundCents(debtor.netBalance))
    let allocated = 0

    creditors.forEach((creditor, idx) => {
      const credCents = roundCents(creditor.netBalance)
      const transferCents =
        idx === creditors.length - 1
          ? Math.max(0, debtCents - allocated)
          : Math.round((debtCents * credCents) / totalCreditCents)
      allocated += transferCents

      if (transferCents > 0) {
        transfers.push({
          fromUserId: debtor.userId,
          fromUserName: debtor.userName,
          fromIsOffline: debtor.isOffline,
          toUserId: creditor.userId,
          toUserName: creditor.userName,
          toIsOffline: creditor.isOffline,
          ...(creditor.userUpiId ? { toUserUpiId: creditor.userUpiId } : {}),
          amount: fromCents(transferCents),
        })
      }
    })
  })

  return transfers.sort((a, b) => b.amount - a.amount)
}

/**
 * Simplify group debts to minimize number of transactions
 * Works in integer cents to prevent floating-point drift
 */
export function simplifyGroupDebts(balances: GroupMemberBalance[]): DebtTransfer[] {
  const transfers: DebtTransfer[] = []

  const creditors = balances
    .filter((b) => roundCents(b.netBalance) > 0)
    .map((b) => ({ ...b, remainingCents: roundCents(b.netBalance) }))
    .sort((a, b) => b.remainingCents - a.remainingCents)

  const debtors = balances
    .filter((b) => roundCents(b.netBalance) < 0)
    .map((b) => ({ ...b, remainingCents: Math.abs(roundCents(b.netBalance)) }))
    .sort((a, b) => b.remainingCents - a.remainingCents)

  let creditorIndex = 0
  let debtorIndex = 0

  while (creditorIndex < creditors.length && debtorIndex < debtors.length) {
    const creditor = creditors[creditorIndex]
    const debtor = debtors[debtorIndex]

    const transferCents = Math.min(creditor.remainingCents, debtor.remainingCents)

    if (transferCents > 0) {
      transfers.push({
        fromUserId: debtor.userId,
        fromUserName: debtor.userName,
        fromIsOffline: debtor.isOffline,
        toUserId: creditor.userId,
        toUserName: creditor.userName,
        toIsOffline: creditor.isOffline,
        ...(creditor.userUpiId ? { toUserUpiId: creditor.userUpiId } : {}),
        amount: fromCents(transferCents),
      })

      creditor.remainingCents -= transferCents
      debtor.remainingCents -= transferCents
    }

    if (creditor.remainingCents <= 0) {
      creditorIndex++
    }
    if (debtor.remainingCents <= 0) {
      debtorIndex++
    }
  }

  return transfers
}
