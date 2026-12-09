import { after, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import AppError from '../src/app/(app)/error'
import GlobalError from '../src/app/error'
import { SiteFooter } from '../src/components/layout/site-footer'
import { GroupBalancesSection } from '../src/components/groups/group-balances-section'
import { POST as joinGroupPost } from '../src/app/api/groups/join/route'
import { prisma } from '../src/lib/prisma'

;(globalThis as unknown as { React?: typeof React }).React = React

const rateLimitCleanupKeys: string[] = []

describe('E2E UI Components & Route Boundaries', () => {
  after(async () => {
    if (rateLimitCleanupKeys.length > 0) {
      await prisma.rateLimit.deleteMany({ where: { key: { in: rateLimitCleanupKeys } } })
    }
  })

  it('renders route error boundaries (AppError & GlobalError) with retry and navigation links', () => {
    const err = new Error('Simulated crash')

    const appHtml = renderToStaticMarkup(
      React.createElement(AppError, { error: err, reset: () => {} })
    )
    assert.ok(appHtml.includes('Something went wrong'))
    assert.ok(appHtml.includes('Try again'))
    assert.ok(appHtml.includes('href="/dashboard"'))

    const rootHtml = renderToStaticMarkup(
      React.createElement(GlobalError, { error: err, reset: () => {} })
    )
    assert.ok(rootHtml.includes('Unexpected application error'))
    assert.ok(rootHtml.includes('Try again'))
    assert.ok(rootHtml.includes('href="/"'))
  })

  it('renders unified SiteFooter with copyright and Nilay Mehta credit link', () => {
    const html = renderToStaticMarkup(React.createElement(SiteFooter))
    assert.ok(html.includes('SplitMate'))
    assert.ok(html.includes('Nilay Mehta'))
    assert.ok(html.includes('https://mnilay.com'))
  })

  it('renders Pay via UPI deep link in GroupBalancesSection for INR groups when creditor has a UPI ID', () => {
    const html = renderToStaticMarkup(
      React.createElement(GroupBalancesSection, {
        groupId: 'grp-inr-1',
        groupCurrency: 'INR',
        currentUserId: 'user-debtor',
        balances: [
          {
            userId: 'user-creditor',
            userName: 'Aarav',
            userEmail: 'aarav@example.com',
            userUpiId: 'aarav@okhdfcbank',
            totalPaid: 1000,
            totalOwed: 500,
            netBalance: 500,
          },
          {
            userId: 'user-debtor',
            userName: 'Diya',
            userEmail: 'diya@example.com',
            userUpiId: null,
            totalPaid: 0,
            totalOwed: 500,
            netBalance: -500,
          },
        ],
        suggestedTransfers: [
          {
            fromUserId: 'user-debtor',
            fromUserName: 'Diya',
            toUserId: 'user-creditor',
            toUserName: 'Aarav',
            toUserUpiId: 'aarav@okhdfcbank',
            amount: 500,
          },
        ],
      })
    )

    assert.ok(html.includes('Pay via UPI'))
    assert.ok(html.includes('upi://pay?'))
    assert.ok(html.includes('aarav%40okhdfcbank'))
    assert.ok(html.includes('am=500.00'))
    assert.ok(html.includes('cu=INR'))
  })

  it('hides Pay via UPI link when logged-in user is not the payer', () => {
    const html = renderToStaticMarkup(
      React.createElement(GroupBalancesSection, {
        groupId: 'grp-inr-2',
        groupCurrency: 'INR',
        currentUserId: 'user-creditor',
        balances: [
          {
            userId: 'user-creditor',
            userName: 'Aarav',
            userEmail: 'aarav@example.com',
            userUpiId: 'aarav@okhdfcbank',
            totalPaid: 1000,
            totalOwed: 500,
            netBalance: 500,
          },
          {
            userId: 'user-debtor',
            userName: 'Diya',
            userEmail: 'diya@example.com',
            userUpiId: null,
            totalPaid: 0,
            totalOwed: 500,
            netBalance: -500,
          },
        ],
        suggestedTransfers: [
          {
            fromUserId: 'user-debtor',
            fromUserName: 'Diya',
            toUserId: 'user-creditor',
            toUserName: 'Aarav',
            toUserUpiId: 'aarav@okhdfcbank',
            amount: 500,
          },
        ],
      })
    )

    assert.equal(html.includes('Pay via UPI'), false)
    assert.equal(html.includes('upi://pay?'), false)
  })

  it('does not render Pay via UPI for non-INR groups', () => {
    const html = renderToStaticMarkup(
      React.createElement(GroupBalancesSection, {
        groupId: 'grp-usd-1',
        groupCurrency: 'USD',
        currentUserId: 'user-debtor',
        balances: [
          {
            userId: 'user-creditor',
            userName: 'Aarav',
            userEmail: 'aarav@example.com',
            userUpiId: 'aarav@okhdfcbank',
            totalPaid: 100,
            totalOwed: 50,
            netBalance: 50,
          },
          {
            userId: 'user-debtor',
            userName: 'Diya',
            userEmail: 'diya@example.com',
            totalPaid: 0,
            totalOwed: 50,
            netBalance: -50,
          },
        ],
        suggestedTransfers: [
          {
            fromUserId: 'user-debtor',
            fromUserName: 'Diya',
            toUserId: 'user-creditor',
            toUserName: 'Aarav',
            toUserUpiId: 'aarav@okhdfcbank',
            amount: 50,
          },
        ],
      })
    )

    assert.equal(html.includes('Pay via UPI'), false)
    assert.equal(html.includes('upi://pay?'), false)
  })

  it('enforces distributed IP rate limiting on POST /api/groups/join returning 429 + Retry-After', async () => {
    const testIp = `203.0.113.${Math.floor(Math.random() * 200) + 1}`
    rateLimitCleanupKeys.push(`group-join:${testIp}`)

    await prisma.rateLimit.upsert({
      where: { key: `group-join:${testIp}` },
      create: {
        key: `group-join:${testIp}`,
        count: 20,
        resetAt: new Date(Date.now() + 60_000),
      },
      update: {
        count: 20,
        resetAt: new Date(Date.now() + 60_000),
      },
    })

    const req = new Request('http://localhost:3000/api/groups/join', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-real-ip': testIp,
      },
      body: JSON.stringify({ inviteCode: 'test-code' }),
    })

    const res = await joinGroupPost(req)
    assert.equal(res.status, 429)
    assert.ok(Number(res.headers.get('Retry-After')) >= 1)
  })
})
