import { describe, it, after } from 'node:test'
import assert from 'node:assert/strict'
import { Prisma } from '@prisma/client'
import { prisma } from '../src/lib/prisma'
import { calculateSplit } from '../src/lib/split'
import { getGroupMemberBalances, getGroupSuggestedTransfers } from '../src/lib/balances'

const runId = `test_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
const createdGroupIds: string[] = []
const createdUserIds: string[] = []

async function createTestUser(label: string) {
  const user = await prisma.user.create({
    data: {
      email: `${runId}_${label}@test.local`,
      name: `Test ${label}`,
    },
  })
  createdUserIds.push(user.id)
  return user
}

async function createTestGroup(ownerId: string, name: string, simplifyDebts = true) {
  const group = await prisma.group.create({
    data: {
      name: `${runId}_${name}`,
      inviteCode: `${runId}_${Math.random().toString(36).slice(2, 8)}`,
      simplifyDebts,
      members: {
        create: { userId: ownerId, role: 'OWNER' },
      },
    },
  })
  createdGroupIds.push(group.id)
  return group
}

function assertZeroSum(balances: Array<{ netBalance: number }>, context: string) {
  const sumCents = balances.reduce((s, b) => s + Math.round(b.netBalance * 100), 0)
  assert.equal(sumCents, 0, `${context}: group balances must sum to 0 cents (got ${sumCents})`)
}

describe('Step 9: Balance Calculation Engine (Scenarios A–G)', () => {
  after(async () => {
    for (const groupId of createdGroupIds) {
      await prisma.settlement.deleteMany({ where: { groupId } })
      await prisma.expense.deleteMany({ where: { groupId } })
      await prisma.offlineUser.deleteMany({ where: { groupId } })
      await prisma.group.deleteMany({ where: { id: groupId } })
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } })
    }
    await prisma.$disconnect()
  })

  it('Scenario A: Two real users split equally', async () => {
    const u1 = await createTestUser('A1')
    const u2 = await createTestUser('A2')
    const g = await createTestGroup(u1.id, 'ScenarioA')
    await prisma.groupMember.create({ data: { groupId: g.id, userId: u2.id, role: 'MEMBER' } })

    const split = calculateSplit(
      100,
      [
        { userId: u1.id, name: 'A1', shareType: 'EQUAL', shareValue: 1 },
        { userId: u2.id, name: 'A2', shareType: 'EQUAL', shareValue: 1 },
      ],
      'EQUAL'
    )
    assert.equal(split.isValid, true)

    await prisma.expense.create({
      data: {
        groupId: g.id,
        createdById: u1.id,
        paidById: u1.id,
        description: 'Dinner',
        category: 'Food & Dining',
        amount: new Prisma.Decimal('100.00'),
        participants: {
          create: split.participants.map((p) => ({
            userId: p.userId,
            shareType: 'EQUAL',
            shareValue: p.shareValue,
            owedAmount: p.owedAmount,
          })),
        },
      },
    })

    const balances = await getGroupMemberBalances(g.id)
    assertZeroSum(balances, 'Scenario A')
    const b1 = balances.find((b) => b.userId === u1.id)!
    const b2 = balances.find((b) => b.userId === u2.id)!
    assert.equal(b1.totalPaid, 100)
    assert.equal(b1.totalOwed, 50)
    assert.equal(b1.netBalance, 50)
    assert.equal(b2.totalPaid, 0)
    assert.equal(b2.totalOwed, 50)
    assert.equal(b2.netBalance, -50)
  })

  it('Scenario B: Three real users split ₹100 equally with one paying (exact cent rounding)', async () => {
    const u1 = await createTestUser('B1')
    const u2 = await createTestUser('B2')
    const u3 = await createTestUser('B3')
    const g = await createTestGroup(u1.id, 'ScenarioB')
    await prisma.groupMember.createMany({
      data: [
        { groupId: g.id, userId: u2.id, role: 'MEMBER' },
        { groupId: g.id, userId: u3.id, role: 'MEMBER' },
      ],
    })

    const split = calculateSplit(
      100,
      [
        { userId: u1.id, name: 'B1', shareType: 'EQUAL', shareValue: 1 },
        { userId: u2.id, name: 'B2', shareType: 'EQUAL', shareValue: 1 },
        { userId: u3.id, name: 'B3', shareType: 'EQUAL', shareValue: 1 },
      ],
      'EQUAL'
    )
    assert.equal(split.isValid, true)
    assert.equal(split.totalOwed, 100)

    await prisma.expense.create({
      data: {
        groupId: g.id,
        createdById: u1.id,
        paidById: u1.id,
        description: 'Cab',
        amount: new Prisma.Decimal('100.00'),
        participants: {
          create: split.participants.map((p) => ({
            userId: p.userId,
            shareType: 'EQUAL',
            shareValue: p.shareValue,
            owedAmount: p.owedAmount,
          })),
        },
      },
    })

    const balances = await getGroupMemberBalances(g.id)
    assertZeroSum(balances, 'Scenario B')
    const b1 = balances.find((b) => b.userId === u1.id)!
    const b2 = balances.find((b) => b.userId === u2.id)!
    const b3 = balances.find((b) => b.userId === u3.id)!
    assert.equal(b1.netBalance, 66.66)
    assert.equal(b2.netBalance, -33.33)
    assert.equal(b3.netBalance, -33.33)
  })

  it('Scenario C: One real user and two offline users share an expense (including offline payer)', async () => {
    const u1 = await createTestUser('C1')
    const g = await createTestGroup(u1.id, 'ScenarioC')
    const off1 = await prisma.offlineUser.create({ data: { groupId: g.id, name: 'Off1' } })
    const off2 = await prisma.offlineUser.create({ data: { groupId: g.id, name: 'Off2' } })

    // Real user pays 90 split 3 ways (30 each)
    await prisma.expense.create({
      data: {
        groupId: g.id,
        createdById: u1.id,
        paidById: u1.id,
        description: 'Lunch',
        amount: new Prisma.Decimal('90.00'),
        participants: {
          create: [
            { userId: u1.id, shareType: 'EQUAL', shareValue: 1 / 3, owedAmount: 30 },
            { offlineUserId: off1.id, shareType: 'EQUAL', shareValue: 1 / 3, owedAmount: 30 },
            { offlineUserId: off2.id, shareType: 'EQUAL', shareValue: 1 / 3, owedAmount: 30 },
          ],
        },
      },
    })

    // Offline user Off1 pays 60 split 3 ways (20 each)
    await prisma.expense.create({
      data: {
        groupId: g.id,
        createdById: u1.id,
        paidByOfflineUserId: off1.id,
        description: 'Snacks',
        amount: new Prisma.Decimal('60.00'),
        participants: {
          create: [
            { userId: u1.id, shareType: 'EQUAL', shareValue: 1 / 3, owedAmount: 20 },
            { offlineUserId: off1.id, shareType: 'EQUAL', shareValue: 1 / 3, owedAmount: 20 },
            { offlineUserId: off2.id, shareType: 'EQUAL', shareValue: 1 / 3, owedAmount: 20 },
          ],
        },
      },
    })

    const balances = await getGroupMemberBalances(g.id)
    assertZeroSum(balances, 'Scenario C')
    const bReal = balances.find((b) => b.userId === u1.id)!
    const bOff1 = balances.find((b) => b.userId === off1.id)!
    const bOff2 = balances.find((b) => b.userId === off2.id)!

    assert.equal(bReal.netBalance, 40) // paid 90, owed 50
    assert.equal(bOff1.totalPaid, 60)
    assert.equal(bOff1.netBalance, 10) // paid 60, owed 50
    assert.equal(bOff2.netBalance, -50) // paid 0, owed 50
  })

  it('Scenario D: Offline user bound to existing real user merges balances and disappears from unbound list', async () => {
    const u1 = await createTestUser('D1')
    const u2 = await createTestUser('D2')
    const g = await createTestGroup(u1.id, 'ScenarioD')
    await prisma.groupMember.create({ data: { groupId: g.id, userId: u2.id, role: 'MEMBER' } })
    const off = await prisma.offlineUser.create({ data: { groupId: g.id, name: 'OfflineD2' } })

    // u1 pays 100 split between u1 (40) and off (60)
    await prisma.expense.create({
      data: {
        groupId: g.id,
        createdById: u1.id,
        paidById: u1.id,
        description: 'Tickets',
        amount: new Prisma.Decimal('100.00'),
        participants: {
          create: [
            { userId: u1.id, shareType: 'EXACT', shareValue: 40, owedAmount: 40 },
            { offlineUserId: off.id, shareType: 'EXACT', shareValue: 60, owedAmount: 60 },
          ],
        },
      },
    })

    // off pays 40 split between u1 (20) and u2 (20)
    await prisma.expense.create({
      data: {
        groupId: g.id,
        createdById: u1.id,
        paidByOfflineUserId: off.id,
        description: 'Parking',
        amount: new Prisma.Decimal('40.00'),
        participants: {
          create: [
            { userId: u1.id, shareType: 'EQUAL', shareValue: 0.5, owedAmount: 20 },
            { userId: u2.id, shareType: 'EQUAL', shareValue: 0.5, owedAmount: 20 },
          ],
        },
      },
    })

    // Now bind off -> u2
    await prisma.offlineUser.update({
      where: { id: off.id },
      data: { boundUserId: u2.id },
    })

    const balances = await getGroupMemberBalances(g.id)
    assertZeroSum(balances, 'Scenario D')
    // Bound offline user must NOT appear separately
    assert.equal(
      balances.some((b) => b.userId === off.id),
      false
    )
    assert.equal(balances.length, 2)

    const b1 = balances.find((b) => b.userId === u1.id)!
    const b2 = balances.find((b) => b.userId === u2.id)!
    // u1: paid 100, owed 40+20=60 => +40
    assert.equal(b1.netBalance, 40)
    // u2 (merged with off): paid 40, owed 60+20=80 => -40
    assert.equal(b2.totalPaid, 40)
    assert.equal(b2.totalOwed, 80)
    assert.equal(b2.netBalance, -40)
  })

  it('Scenario E: Multiple offline identities bound to the same real user merge cleanly', async () => {
    const u1 = await createTestUser('E1')
    const u2 = await createTestUser('E2')
    const g = await createTestGroup(u1.id, 'ScenarioE')
    await prisma.groupMember.create({ data: { groupId: g.id, userId: u2.id, role: 'MEMBER' } })
    const offA = await prisma.offlineUser.create({ data: { groupId: g.id, name: 'AliasA' } })
    const offB = await prisma.offlineUser.create({ data: { groupId: g.id, name: 'AliasB' } })

    // All 4 identities share a single 120 expense (30 each), paid by u1
    await prisma.expense.create({
      data: {
        groupId: g.id,
        createdById: u1.id,
        paidById: u1.id,
        description: 'Hotel',
        amount: new Prisma.Decimal('120.00'),
        participants: {
          create: [
            { userId: u1.id, shareType: 'EQUAL', shareValue: 0.25, owedAmount: 30 },
            { userId: u2.id, shareType: 'EQUAL', shareValue: 0.25, owedAmount: 30 },
            { offlineUserId: offA.id, shareType: 'EQUAL', shareValue: 0.25, owedAmount: 30 },
            { offlineUserId: offB.id, shareType: 'EQUAL', shareValue: 0.25, owedAmount: 30 },
          ],
        },
      },
    })

    // Bind BOTH offA and offB to u2
    await prisma.offlineUser.updateMany({
      where: { id: { in: [offA.id, offB.id] } },
      data: { boundUserId: u2.id },
    })

    const balances = await getGroupMemberBalances(g.id)
    assertZeroSum(balances, 'Scenario E')
    assert.equal(balances.length, 2)
    const b1 = balances.find((b) => b.userId === u1.id)!
    const b2 = balances.find((b) => b.userId === u2.id)!
    assert.equal(b1.netBalance, 90)
    assert.equal(b2.totalOwed, 90)
    assert.equal(b2.netBalance, -90)
  })

  it('Scenario F: Partial settlement reduces outstanding balance accurately', async () => {
    const u1 = await createTestUser('F1')
    const u2 = await createTestUser('F2')
    const g = await createTestGroup(u1.id, 'ScenarioF')
    await prisma.groupMember.create({ data: { groupId: g.id, userId: u2.id, role: 'MEMBER' } })
    const off = await prisma.offlineUser.create({ data: { groupId: g.id, name: 'OffF' } })

    // u1 pays 150 split equally among u1, u2, off (50 each)
    await prisma.expense.create({
      data: {
        groupId: g.id,
        createdById: u1.id,
        paidById: u1.id,
        description: 'Groceries',
        amount: new Prisma.Decimal('150.00'),
        participants: {
          create: [
            { userId: u1.id, shareType: 'EQUAL', shareValue: 1 / 3, owedAmount: 50 },
            { userId: u2.id, shareType: 'EQUAL', shareValue: 1 / 3, owedAmount: 50 },
            { offlineUserId: off.id, shareType: 'EQUAL', shareValue: 1 / 3, owedAmount: 50 },
          ],
        },
      },
    })

    // Partial settlements: u2 pays u1 20, off pays u1 35
    await prisma.settlement.create({
      data: { groupId: g.id, fromUserId: u2.id, toUserId: u1.id, amount: 20, method: 'UPI' },
    })
    await prisma.settlement.create({
      data: {
        groupId: g.id,
        fromOfflineUserId: off.id,
        toUserId: u1.id,
        amount: 35,
        method: 'CASH',
      },
    })

    const balances = await getGroupMemberBalances(g.id)
    assertZeroSum(balances, 'Scenario F')
    assert.equal(balances.find((b) => b.userId === u1.id)!.netBalance, 45) // 100 - 20 - 35
    assert.equal(balances.find((b) => b.userId === u2.id)!.netBalance, -30) // -50 + 20
    assert.equal(balances.find((b) => b.userId === off.id)!.netBalance, -15) // -50 + 35
  })

  it('Scenario G: Multiple groups stay isolated and edited/deleted expenses + renamed members update balances', async () => {
    const u1 = await createTestUser('G1')
    const u2 = await createTestUser('G2')
    const g1 = await createTestGroup(u1.id, 'ScenarioG1')
    const g2 = await createTestGroup(u1.id, 'ScenarioG2')
    await prisma.groupMember.create({ data: { groupId: g1.id, userId: u2.id, role: 'MEMBER' } })
    await prisma.groupMember.create({ data: { groupId: g2.id, userId: u2.id, role: 'MEMBER' } })

    const off1 = await prisma.offlineUser.create({ data: { groupId: g1.id, name: 'BeforeRename' } })

    const expKeep = await prisma.expense.create({
      data: {
        groupId: g1.id,
        createdById: u1.id,
        paidById: u1.id,
        description: 'Exp1',
        amount: new Prisma.Decimal('100.00'),
        participants: {
          create: [
            { userId: u1.id, shareType: 'EQUAL', shareValue: 0.5, owedAmount: 50 },
            { offlineUserId: off1.id, shareType: 'EQUAL', shareValue: 0.5, owedAmount: 50 },
          ],
        },
      },
    })

    const expDelete = await prisma.expense.create({
      data: {
        groupId: g1.id,
        createdById: u1.id,
        paidById: u1.id,
        description: 'TempExp',
        amount: new Prisma.Decimal('200.00'),
        participants: {
          create: [
            { userId: u1.id, shareType: 'EQUAL', shareValue: 0.5, owedAmount: 100 },
            { userId: u2.id, shareType: 'EQUAL', shareValue: 0.5, owedAmount: 100 },
          ],
        },
      },
    })

    // Group 2 has separate expense
    await prisma.expense.create({
      data: {
        groupId: g2.id,
        createdById: u2.id,
        paidById: u2.id,
        description: 'G2Exp',
        amount: new Prisma.Decimal('80.00'),
        participants: {
          create: [
            { userId: u1.id, shareType: 'EQUAL', shareValue: 0.5, owedAmount: 40 },
            { userId: u2.id, shareType: 'EQUAL', shareValue: 0.5, owedAmount: 40 },
          ],
        },
      },
    })

    // Rename offline member, edit expKeep to 120 (60/60), delete expDelete
    await prisma.offlineUser.update({ where: { id: off1.id }, data: { name: 'AfterRename' } })
    await prisma.$transaction(async (tx) => {
      await tx.expense.update({ where: { id: expKeep.id }, data: { amount: 120 } })
      await tx.expenseParticipant.deleteMany({ where: { expenseId: expKeep.id } })
      await tx.expenseParticipant.createMany({
        data: [
          {
            expenseId: expKeep.id,
            userId: u1.id,
            shareType: 'EQUAL',
            shareValue: 0.5,
            owedAmount: 60,
          },
          {
            expenseId: expKeep.id,
            offlineUserId: off1.id,
            shareType: 'EQUAL',
            shareValue: 0.5,
            owedAmount: 60,
          },
        ],
      })
      await tx.expense.delete({ where: { id: expDelete.id } })
    })

    const g1Balances = await getGroupMemberBalances(g1.id)
    const g2Balances = await getGroupMemberBalances(g2.id)
    assertZeroSum(g1Balances, 'Scenario G Group 1')
    assertZeroSum(g2Balances, 'Scenario G Group 2')

    const offBalance = g1Balances.find((b) => b.userId === off1.id)!
    assert.equal(offBalance.userName, 'AfterRename')
    assert.equal(offBalance.netBalance, -60)
    assert.equal(g1Balances.find((b) => b.userId === u1.id)!.netBalance, 60)
    assert.equal(g1Balances.find((b) => b.userId === u2.id)!.netBalance, 0)

    // Group 2 remains isolated
    assert.equal(g2Balances.find((b) => b.userId === u2.id)!.netBalance, 40)
    assert.equal(g2Balances.find((b) => b.userId === u1.id)!.netBalance, -40)

    // Transfers only reflect group 1
    const transfers = await getGroupSuggestedTransfers(g1.id)
    assert.equal(transfers.length, 1)
    assert.equal(transfers[0].fromUserId, off1.id)
    assert.equal(transfers[0].toUserId, u1.id)
    assert.equal(transfers[0].amount, 60)
  })
})
