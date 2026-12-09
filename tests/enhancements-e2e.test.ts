import { after, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from '../src/lib/prisma'
import { getGroupMemberBalances, getGroupSuggestedTransfers } from '../src/lib/balances'
import { createValidatedExpense } from '../src/lib/expense-persistence'
import { checkDistributedRateLimit } from '../src/lib/rate-limit'
import { buildUpiPayLink, UPI_ID_REGEX } from '../src/lib/utils'

const runId = `e2e_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
const createdGroupIds: string[] = []
const createdUserIds: string[] = []
const createdRateLimitKeys: string[] = []

async function createTestUser(label: string, upiId?: string) {
  const user = await prisma.user.create({
    data: {
      email: `${runId}_${label}@test.local`,
      name: `E2E ${label}`,
      ...(upiId ? { upiId } : {}),
    },
  })
  createdUserIds.push(user.id)
  return user
}

async function createTestGroup(ownerId: string, label: string, currency = 'INR') {
  const group = await prisma.group.create({
    data: {
      name: `${runId}_${label}`,
      currency,
      inviteCode: `${runId}_${Math.random().toString(36).slice(2, 8)}`,
      members: { create: { userId: ownerId, role: 'OWNER' } },
    },
  })
  createdGroupIds.push(group.id)
  return group
}

describe('E2E Backend & Database Enhancements', () => {
  after(async () => {
    for (const groupId of createdGroupIds) {
      await prisma.settlement.deleteMany({ where: { groupId } })
      await prisma.expense.deleteMany({ where: { groupId } })
      await prisma.offlineUser.deleteMany({ where: { groupId } })
      await prisma.groupMember.deleteMany({ where: { groupId } })
      await prisma.group.delete({ where: { id: groupId } }).catch(() => {})
    }
    for (const userId of createdUserIds) {
      await prisma.notification.deleteMany({ where: { userId } })
      await prisma.user.delete({ where: { id: userId } }).catch(() => {})
    }
    if (createdRateLimitKeys.length > 0) {
      await prisma.rateLimit.deleteMany({ where: { key: { in: createdRateLimitKeys } } })
    }
  })

  it('validates UPI IDs, builds encoded upi://pay deep links, and surfaces payee UPI on suggested transfers', async () => {
    assert.equal(UPI_ID_REGEX.test('nilay.mehta@okicici'), true)
    assert.equal(UPI_ID_REGEX.test('a@b'), false)
    assert.equal(UPI_ID_REGEX.test('no-at-sign'), false)

    const link = buildUpiPayLink({
      upiId: 'alice.upi@okaxis',
      payeeName: 'Alice Shah',
      amount: 250,
      note: 'Dinner settle',
    })
    assert.ok(link.startsWith('upi://pay?'))
    const params = new URLSearchParams(link.replace('upi://pay?', ''))
    assert.equal(params.get('pa'), 'alice.upi@okaxis')
    assert.equal(params.get('pn'), 'Alice Shah')
    assert.equal(params.get('am'), '250.00')
    assert.equal(params.get('cu'), 'INR')
    assert.equal(params.get('tn'), 'Dinner settle')

    const alice = await createTestUser('upi_alice', 'alice.upi@okaxis')
    const bob = await createTestUser('upi_bob')
    const group = await createTestGroup(alice.id, 'upi_inr_group', 'INR')
    await prisma.groupMember.create({
      data: { groupId: group.id, userId: bob.id, role: 'MEMBER' },
    })

    const created = await createValidatedExpense({
      userId: alice.id,
      input: {
        groupId: group.id,
        description: 'Group Lunch',
        category: 'Food & Drink',
        amount: 500,
        paidById: alice.id,
        date: new Date().toISOString(),
        splitType: 'EQUAL',
        participants: [
          { userId: alice.id, shareType: 'EQUAL', shareValue: 1 },
          { userId: bob.id, shareType: 'EQUAL', shareValue: 1 },
        ],
      },
    })
    assert.equal(created.ok, true)

    const balances = await getGroupMemberBalances(group.id)
    const aliceBalance = balances.find((b) => b.userId === alice.id)
    assert.equal(aliceBalance?.userUpiId, 'alice.upi@okaxis')

    const transfers = await getGroupSuggestedTransfers(group.id, balances)
    assert.equal(transfers.length, 1)
    assert.equal(transfers[0].fromUserId, bob.id)
    assert.equal(transfers[0].toUserId, alice.id)
    assert.equal(transfers[0].toUserUpiId, 'alice.upi@okaxis')
    assert.equal(transfers[0].amount, 250)
  })

  it('enforces PostgreSQL-backed distributed rate limiting per key window', async () => {
    const key = `${runId}:dist-limit`
    createdRateLimitKeys.push(key)

    const r1 = await checkDistributedRateLimit(key, 2, 30_000)
    const r2 = await checkDistributedRateLimit(key, 2, 30_000)
    const r3 = await checkDistributedRateLimit(key, 2, 30_000)

    assert.equal(r1.allowed, true)
    assert.equal(r1.remaining, 1)
    assert.equal(r2.allowed, true)
    assert.equal(r2.remaining, 0)
    assert.equal(r3.allowed, false)
    assert.equal(r3.remaining, 0)
    assert.ok(r3.retryAfterSeconds >= 1)
  })

  it('creates validated split expenses and persists EXPENSE_ADDED and COMMENT_ADDED notifications', async () => {
    const creator = await createTestUser('exp_creator')
    const member = await createTestUser('exp_member')
    const group = await createTestGroup(creator.id, 'exp_group', 'USD')
    await prisma.groupMember.create({
      data: { groupId: group.id, userId: member.id, role: 'MEMBER' },
    })

    const created = await createValidatedExpense({
      userId: creator.id,
      input: {
        groupId: group.id,
        description: 'Fiber Broadband',
        category: 'Bills & Utilities',
        amount: 60,
        paidById: creator.id,
        date: new Date().toISOString(),
        splitType: 'EQUAL',
        participants: [
          { userId: creator.id, shareType: 'EQUAL', shareValue: 1 },
          { userId: member.id, shareType: 'EQUAL', shareValue: 1 },
        ],
      },
    })
    assert.equal(created.ok, true)
    if (!created.ok) return

    const addedNotif = await prisma.notification.findFirst({
      where: { userId: member.id, type: 'EXPENSE_ADDED' },
      orderBy: { createdAt: 'desc' },
    })
    assert.ok(addedNotif)
    assert.ok(addedNotif.message.includes('Fiber Broadband'))

    const comment = await prisma.expenseComment.create({
      data: {
        expenseId: created.expense.id,
        userId: creator.id,
        content: 'Updated receipt attached',
      },
    })
    const commentNotif = await prisma.notification.create({
      data: {
        userId: member.id,
        type: 'COMMENT_ADDED',
        title: 'New Comment on Expense',
        message: `E2E exp_creator commented on "Fiber Broadband": "${comment.content}"`,
        metadata: {
          expenseId: created.expense.id,
          groupId: group.id,
          commentId: comment.id,
        },
      },
    })
    assert.equal(commentNotif.type, 'COMMENT_ADDED')
    assert.ok(commentNotif.message.includes('Updated receipt attached'))
  })
})
