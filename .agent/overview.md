# Project Overview

SplitMate is a shared group expense and settlement tracker (Splitwise-style).
Users create groups, add expenses split across registered members and
"offline" participants (people without accounts), record settlements, and view
balances, insights, and reports.

## Tech stack

- **Next.js 15** (App Router) + **React 18** + **TypeScript**
- **Prisma 6** ORM with SQLite in dev (`DATABASE_URL` in `.env`); deployed on
  Vercel with `prisma migrate deploy` via `vercel-build`
- **NextAuth** (`@auth/prisma-adapter`) — Google sign-in
- **Tailwind CSS** + Radix UI primitives + custom design tokens in
  `src/app/globals.css` (dark default theme, `.light` override)
- **next-pwa** service worker (`public/sw.js`) — PWA with `/offline` fallback
- Charts: `recharts` + `d3-sankey`, lazy-loaded via
  `src/components/groups/lazy-group-insights.tsx`
- Validation: `zod` + `react-hook-form`
- Tests: node test runner via `tsx --test` (`tests/*.test.ts`)

## Domain concepts

- **Group** — container for members, expenses, settlements, invite links
- **GroupMember** — registered `User` belonging to a group (`MemberRole`:
  OWNER/ADMIN/MEMBER)
- **OfflineUser** — participant without an account; can later claim a real
  account via `OfflineUserClaim` + `/bind/[claimCode]`
- **Expense** — amount, payer (`User` or `OfflineUser`), split across
  `ExpenseParticipant`s (`ShareType`: equal/exact/percent/shares)
- **Settlement** — direct payment between two parties (`SettlementMethod`:
  CASH/UPI/BANK/OTHER) that reduces net balances
- **Notification / PushSubscription** — in-app notifications + Web Push

## Key product rules

- Balances are derived (who owes whom), then simplified into a minimal set of
  settlements — see `src/lib/balances.ts` and `src/lib/split.ts`
- Registered users and offline users are distinct entities everywhere;
  `OfflineUser.boundUserId` links a claimed offline user to a real account
- All money amounts are stored as numbers; currency is per-group
  (`Group.currency`, default INR) — format with `formatCurrency` from
  `src/lib/utils.ts`, never hardcode `₹`
