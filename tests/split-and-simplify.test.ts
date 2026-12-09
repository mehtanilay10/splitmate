import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { calculateSplit } from '../src/lib/split'
import {
  simplifyGroupDebts,
  getDirectTransfers,
  type GroupMemberBalance,
} from '../src/lib/balances'

describe('Step 8 & 10: Split Calculation & Smart Debt Simplification', () => {
  it('reconciles equal split of 100 across 3 participants to 100.00', () => {
    const res = calculateSplit(
      100,
      [
        { userId: 'u1', name: 'U1', shareType: 'EQUAL', shareValue: 1 },
        { userId: 'u2', name: 'U2', shareType: 'EQUAL', shareValue: 1 },
        { userId: 'u3', name: 'U3', shareType: 'EQUAL', shareValue: 1 },
      ],
      'EQUAL'
    )
    assert.equal(res.isValid, true)
    assert.equal(res.totalOwed, 100)
    assert.deepEqual(
      res.participants.map((p) => p.owedAmount),
      [33.34, 33.33, 33.33]
    )
  })

  it('validates percentage split must equal 100% and handles uneven percentages exactly', () => {
    const bad = calculateSplit(
      100,
      [
        { userId: 'u1', name: 'U1', shareType: 'PERCENTAGE', shareValue: 50 },
        { userId: 'u2', name: 'U2', shareType: 'PERCENTAGE', shareValue: 40 },
      ],
      'PERCENTAGE'
    )
    assert.equal(bad.isValid, false)

    const good = calculateSplit(
      10,
      [
        { userId: 'u1', name: 'U1', shareType: 'PERCENTAGE', shareValue: 33.33 },
        { userId: 'u2', name: 'U2', shareType: 'PERCENTAGE', shareValue: 33.33 },
        { userId: 'u3', name: 'U3', shareType: 'PERCENTAGE', shareValue: 33.34 },
      ],
      'PERCENTAGE'
    )
    assert.equal(good.isValid, true)
    assert.equal(good.totalOwed, 10)
  })

  it('rejects duplicate participants, negative amounts, and mismatched exact splits', () => {
    const dup = calculateSplit(
      50,
      [
        { userId: 'u1', name: 'U1', shareType: 'EQUAL', shareValue: 1 },
        { userId: 'u1', name: 'U1', shareType: 'EQUAL', shareValue: 1 },
      ],
      'EQUAL'
    )
    assert.equal(dup.isValid, false)

    const neg = calculateSplit(
      50,
      [
        { userId: 'u1', name: 'U1', shareType: 'EXACT', shareValue: -10 },
        { userId: 'u2', name: 'U2', shareType: 'EXACT', shareValue: 60 },
      ],
      'EXACT'
    )
    assert.equal(neg.isValid, false)

    const mismatch = calculateSplit(
      50,
      [
        { userId: 'u1', name: 'U1', shareType: 'EXACT', shareValue: 20 },
        { userId: 'u2', name: 'U2', shareType: 'EXACT', shareValue: 25 },
      ],
      'EXACT'
    )
    assert.equal(mismatch.isValid, false)
  })

  it('returns empty transfers when all balances are zero', () => {
    const balances: GroupMemberBalance[] = [
      {
        userId: 'u1',
        userName: 'Alice',
        userEmail: '',
        totalPaid: 50,
        totalOwed: 50,
        netBalance: 0,
      },
      { userId: 'u2', userName: 'Bob', userEmail: '', totalPaid: 50, totalOwed: 50, netBalance: 0 },
    ]
    assert.deepEqual(simplifyGroupDebts(balances), [])
    assert.deepEqual(getDirectTransfers(balances), [])
  })

  it('simplifies multiple creditors and debtors including offline users with zero duplicates', () => {
    const balances: GroupMemberBalance[] = [
      {
        userId: 'u1',
        userName: 'Alice',
        userEmail: '',
        isOffline: false,
        totalPaid: 150,
        totalOwed: 50,
        netBalance: 100,
      },
      {
        userId: 'u2',
        userName: 'Bob',
        userEmail: '',
        isOffline: false,
        totalPaid: 90,
        totalOwed: 50,
        netBalance: 40,
      },
      {
        userId: 'off1',
        userName: 'Charlie',
        userEmail: '',
        isOffline: true,
        totalPaid: 0,
        totalOwed: 80,
        netBalance: -80,
      },
      {
        userId: 'u3',
        userName: 'Dave',
        userEmail: '',
        isOffline: false,
        totalPaid: 0,
        totalOwed: 60,
        netBalance: -60,
      },
    ]

    const transfers = simplifyGroupDebts(balances)
    // With 2 creditors and 2 debtors, greedy simplification produces 3 transactions (N-1 = 3)
    assert.equal(transfers.length, 3)

    // Verify exact expected transfers:
    // Largest creditor Alice (+100) vs largest debtor Charlie (-80) => Charlie pays Alice 80
    // Next debtor Dave (-60) pays remaining Alice 20, then Bob 40
    assert.deepEqual(transfers, [
      {
        fromUserId: 'off1',
        fromUserName: 'Charlie',
        fromIsOffline: true,
        toUserId: 'u1',
        toUserName: 'Alice',
        toIsOffline: false,
        amount: 80,
      },
      {
        fromUserId: 'u3',
        fromUserName: 'Dave',
        fromIsOffline: false,
        toUserId: 'u1',
        toUserName: 'Alice',
        toIsOffline: false,
        amount: 20,
      },
      {
        fromUserId: 'u3',
        fromUserName: 'Dave',
        fromIsOffline: false,
        toUserId: 'u2',
        toUserName: 'Bob',
        toIsOffline: false,
        amount: 40,
      },
    ])

    // Verify no self-transfers and no duplicate (from, to) pairs
    const pairs = new Set<string>()
    for (const t of transfers) {
      assert.notEqual(t.fromUserId, t.toUserId)
      const key = `${t.fromUserId}->${t.toUserId}`
      assert.equal(pairs.has(key), false)
      pairs.add(key)
    }

    // Direct transfers produce 4 edges (2 debtors x 2 creditors) summing to 140
    const direct = getDirectTransfers(balances)
    assert.equal(direct.length, 4)
    const directTotal = Math.round(direct.reduce((s, t) => s + t.amount * 100, 0))
    assert.equal(directTotal, 14000)
  })
})
