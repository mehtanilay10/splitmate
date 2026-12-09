export { formatCurrency } from './utils'

export type ShareType = 'EQUAL' | 'PERCENTAGE' | 'EXACT' | 'SHARES'

export const EXPENSE_CATEGORIES = [
  'General',
  'Food & Dining',
  'Travel',
  'Accommodation',
  'Utilities',
  'Shopping',
  'Entertainment',
  'Health',
  'Other',
] as const

export interface Participant {
  userId: string
  name: string
  shareType: ShareType
  shareValue: number
  owedAmount?: number
}

export interface SplitResult {
  participants: Array<{
    userId: string
    shareValue: number
    owedAmount: number
  }>
  totalOwed: number
  isValid: boolean
  errors: string[]
}

function toCents(amount: number): number {
  return Math.round(amount * 100)
}

function fromCents(cents: number): number {
  return Math.round(cents) / 100
}

/**
 * Distribute `totalCents` proportionally by weights using the largest-remainder method
 * so that the sum of integer cents always equals `totalCents` exactly.
 */
function distributeByWeights(totalCents: number, weights: number[]): number[] {
  const totalWeight = weights.reduce((sum, w) => sum + w, 0)
  if (totalWeight <= 0) {
    return weights.map(() => 0)
  }

  const raw = weights.map((w, index) => {
    const exact = (totalCents * w) / totalWeight
    const floored = Math.floor(exact)
    return { index, floored, remainder: exact - floored }
  })

  const allocated = raw.reduce((sum, r) => sum + r.floored, 0)
  const remaining = totalCents - allocated

  // Sort by largest fractional remainder (tie-break by original index for determinism)
  const byRemainder = [...raw].sort((a, b) =>
    b.remainder !== a.remainder ? b.remainder - a.remainder : a.index - b.index
  )

  const result = raw.map((r) => r.floored)
  for (let i = 0; i < remaining; i++) {
    result[byRemainder[i % byRemainder.length].index] += 1
  }

  return result
}

/**
 * Calculate how much each participant owes for an expense.
 * Uses integer-cent arithmetic so participant shares always sum to totalAmount exactly.
 */
export function calculateSplit(
  totalAmount: number,
  participants: Participant[],
  splitType: ShareType
): SplitResult {
  const errors: string[] = []

  if (participants.length === 0) {
    return {
      participants: [],
      totalOwed: 0,
      isValid: false,
      errors: ['At least one participant is required'],
    }
  }

  if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
    return {
      participants: [],
      totalOwed: 0,
      isValid: false,
      errors: ['Amount must be greater than 0'],
    }
  }

  // Duplicate participant check
  const seen = new Set<string>()
  for (const p of participants) {
    if (!p.userId || seen.has(p.userId)) {
      return {
        participants: [],
        totalOwed: 0,
        isValid: false,
        errors: ['Duplicate or invalid participants are not allowed'],
      }
    }
    seen.add(p.userId)

    if (!Number.isFinite(p.shareValue) || p.shareValue < 0) {
      return {
        participants: [],
        totalOwed: 0,
        isValid: false,
        errors: ['Share values cannot be negative'],
      }
    }
  }

  const totalCents = toCents(totalAmount)
  if (totalCents <= 0) {
    return {
      participants: [],
      totalOwed: 0,
      isValid: false,
      errors: ['Amount must be at least 0.01'],
    }
  }

  let result: Array<{ userId: string; shareValue: number; owedAmount: number }>

  switch (splitType) {
    case 'EQUAL':
      result = calculateEqualSplit(totalCents, participants)
      break
    case 'PERCENTAGE':
      result = calculatePercentageSplit(totalCents, participants, errors)
      break
    case 'EXACT':
      result = calculateExactSplit(totalCents, participants, errors)
      break
    case 'SHARES':
      result = calculateSharesSplit(totalCents, participants, errors)
      break
    default:
      return {
        participants: [],
        totalOwed: 0,
        isValid: false,
        errors: ['Invalid split type'],
      }
  }

  const totalOwedCents = result.reduce((sum, p) => sum + toCents(p.owedAmount), 0)
  const totalOwed = fromCents(totalOwedCents)
  const isValid = errors.length === 0 && totalOwedCents === totalCents

  if (!isValid && errors.length === 0) {
    errors.push(
      `Split amounts (${totalOwed.toFixed(2)}) don't equal total amount (${fromCents(totalCents).toFixed(2)})`
    )
  }

  return {
    participants: result,
    totalOwed,
    isValid,
    errors,
  }
}

function calculateEqualSplit(
  totalCents: number,
  participants: Participant[]
): Array<{ userId: string; shareValue: number; owedAmount: number }> {
  const n = participants.length
  const baseCents = Math.floor(totalCents / n)
  const remainder = totalCents - baseCents * n
  const shareValue = 1 / n

  return participants.map((p, index) => ({
    userId: p.userId,
    shareValue,
    owedAmount: fromCents(baseCents + (index < remainder ? 1 : 0)),
  }))
}

function calculatePercentageSplit(
  totalCents: number,
  participants: Participant[],
  errors: string[]
): Array<{ userId: string; shareValue: number; owedAmount: number }> {
  const totalPercentage = participants.reduce((sum, p) => sum + p.shareValue, 0)

  if (Math.abs(totalPercentage - 100) > 0.01) {
    errors.push(`Percentages must add up to 100% (current: ${Number(totalPercentage.toFixed(2))}%)`)
  }

  const centsShares = distributeByWeights(
    totalCents,
    participants.map((p) => p.shareValue)
  )

  return participants.map((p, idx) => ({
    userId: p.userId,
    shareValue: p.shareValue,
    owedAmount: fromCents(centsShares[idx]),
  }))
}

function calculateExactSplit(
  totalCents: number,
  participants: Participant[],
  errors: string[]
): Array<{ userId: string; shareValue: number; owedAmount: number }> {
  const exactCents = participants.map((p) => toCents(p.shareValue))
  const totalExactCents = exactCents.reduce((sum, c) => sum + c, 0)

  if (totalExactCents !== totalCents) {
    errors.push(
      `Exact amounts (${fromCents(totalExactCents).toFixed(2)}) must equal total amount (${fromCents(totalCents).toFixed(2)})`
    )
  }

  return participants.map((p, idx) => ({
    userId: p.userId,
    shareValue: fromCents(exactCents[idx]),
    owedAmount: fromCents(exactCents[idx]),
  }))
}

function calculateSharesSplit(
  totalCents: number,
  participants: Participant[],
  errors: string[]
): Array<{ userId: string; shareValue: number; owedAmount: number }> {
  const totalShares = participants.reduce((sum, p) => sum + p.shareValue, 0)

  if (totalShares <= 0) {
    errors.push('Total shares must be greater than 0')
    return participants.map((p) => ({
      userId: p.userId,
      shareValue: p.shareValue,
      owedAmount: 0,
    }))
  }

  const centsShares = distributeByWeights(
    totalCents,
    participants.map((p) => p.shareValue)
  )

  return participants.map((p, idx) => ({
    userId: p.userId,
    shareValue: p.shareValue,
    owedAmount: fromCents(centsShares[idx]),
  }))
}
