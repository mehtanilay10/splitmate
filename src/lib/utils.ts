import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function getInviteLink(inviteCode: string): string {
  const baseUrl = process.env.NEXTAUTH_URL || 'http://localhost:3000'
  return `${baseUrl}/join/${inviteCode}`
}

export const UPI_ID_REGEX = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z0-9]{2,64}$/

export function buildUpiPayLink(params: {
  upiId: string
  payeeName: string
  amount: number
  note?: string
}): string {
  const query = new URLSearchParams({
    pa: params.upiId.trim(),
    pn: params.payeeName.trim() || 'Recipient',
    am: params.amount.toFixed(2),
    cu: 'INR',
  })
  if (params.note?.trim()) {
    query.set('tn', params.note.trim().slice(0, 80))
  }
  return `upi://pay?${query.toString()}`
}

export function formatCurrency(amount: number | { toString(): string }, currency = 'INR'): string {
  const numericAmount = typeof amount === 'number' ? amount : parseFloat(amount.toString())

  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
  }).format(numericAmount)
}
