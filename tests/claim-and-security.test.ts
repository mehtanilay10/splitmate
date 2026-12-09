import { describe, it, after } from 'node:test'
import assert from 'node:assert/strict'
import { Prisma } from '@prisma/client'
import { prisma } from '../src/lib/prisma'

const runId = `sec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
const createdGroupIds: string[] = []
const createdUserIds: string[] = []

async function createUser(label: string) {
  const u = await prisma.user.create({
    data: { email: `${runId}_${label}@test.local`, name: `Sec ${label}` },
  })
  createdUserIds.push(u.id)
  return u
}

async function createGroup(ownerId: string, label: string) {
  const g = await prisma.group.create({
    data: {
      name: `${runId}_${label}`,
      inviteCode: `${runId}_${Math.random().toString(36).slice(2, 8)}`,
      members: { create: { userId: ownerId, role: 'OWNER' } },
    },
  })
  createdGroupIds.push(g.id)
  return g
}

describe('Step 2, 4, 7: Schema Constraints & Claim/Binding Edge Cases', () => {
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

  it('enforces CHECK constraint: ExpenseParticipant must have exactly one of userId or offlineUserId', async () => {
    const u1 = await createUser('chk1')
    const g = await createGroup(u1.id, 'chkG')
    const off = await prisma.offlineUser.create({ data: { groupId: g.id, name: 'OffChk' } })
    const exp = await prisma.expense.create({
      data: {
        groupId: g.id,
        createdById: u1.id,
        paidById: u1.id,
        description: 'Chk',
        amount: new Prisma.Decimal('10.00'),
      },
    })

    // Both null must fail DB constraint
    await assert.rejects(() =>
      prisma.expenseParticipant.create({
        data: { expenseId: exp.id, shareType: 'EQUAL', shareValue: 1, owedAmount: 10 },
      })
    )

    // Both set must fail DB constraint
    await assert.rejects(() =>
      prisma.expenseParticipant.create({
        data: {
          expenseId: exp.id,
          userId: u1.id,
          offlineUserId: off.id,
          shareType: 'EQUAL',
          shareValue: 1,
          owedAmount: 10,
        },
      })
    )
  })

  it('prevents duplicate group membership at DB level', async () => {
    const u1 = await createUser('dup1')
    const g = await createGroup(u1.id, 'dupG')

    await assert.rejects(() =>
      prisma.groupMember.create({
        data: { groupId: g.id, userId: u1.id, role: 'MEMBER' },
      })
    )
  })

  it('prevents concurrent double-claim of the same offline user via atomic updateMany', async () => {
    const owner = await createUser('raceOwner')
    const claimant1 = await createUser('race1')
    const claimant2 = await createUser('race2')
    const g = await createGroup(owner.id, 'raceG')
    const off = await prisma.offlineUser.create({ data: { groupId: g.id, name: 'RaceOff' } })
    const claimCode = `${runId}_claim`
    await prisma.offlineUserClaim.create({
      data: {
        offlineUserId: off.id,
        claimCode,
        expiresAt: new Date(Date.now() + 60_000),
      },
    })

    const attemptClaim = async (userId: string) => {
      return prisma.$transaction(async (tx) => {
        const deleted = await tx.offlineUserClaim.deleteMany({ where: { claimCode } })
        if (deleted.count !== 1) return false
        const bound = await tx.offlineUser.updateMany({
          where: { id: off.id, boundUserId: null },
          data: { boundUserId: userId },
        })
        return bound.count === 1
      })
    }

    const [r1, r2] = await Promise.all([attemptClaim(claimant1.id), attemptClaim(claimant2.id)])
    assert.equal([r1, r2].filter(Boolean).length, 1, 'Exactly one concurrent claim must succeed')

    const updatedOff = await prisma.offlineUser.findUnique({ where: { id: off.id } })
    assert.ok(updatedOff?.boundUserId === claimant1.id || updatedOff?.boundUserId === claimant2.id)
  })
})
