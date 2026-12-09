# SplitMate

SplitMate is an open-source shared group expense and settlement app built with Next.js 15, React 18, TypeScript, Prisma, and PostgreSQL. It helps trips, flatmates, and shared groups split expenses across registered accounts and offline members, calculate exact cent shares, and clear balances with minimal transfers.

## Features

- **Shared Expense Groups** — Create groups with a chosen default currency (`INR`, `USD`, `EUR`, `GBP`, `AUD`, `CAD`, `SGD`, `JPY`), custom icon/accent, and expiring invite links.
- **Offline Members & Claim Binding** — Include participants who have not signed up yet in expenses and settlements, then share a one-time claim link so their history merges automatically when they join.
- **Exact-Cent Split Engine** — Split bills equally, by percentages summing to `100%`, by exact amounts, or by whole-number shares with deterministic rounding, plus client-side and server-side validation.
- **Blade-First Workflows** — View, add, duplicate, edit, and delete expenses, inspect or edit settlements, and read notifications inside responsive slide-over Blades without full-page detours.
- **One-Tap UPI Settlement Links (`INR`)** — Users can configure their UPI ID in Settings; for `INR` groups, suggested transfers and the settlement form surface a `Pay via UPI` (`upi://pay`) deep link exclusively for the paying user.
- **Smart Debt Simplification** — Aggregates paid, owed, and settled totals per member and minimizes transfers across `Cash`, `UPI`, `Bank Transfer`, and `Other` settlement methods.
- **Dashboard & Filterable Expenses** — Multi-currency balance overview, recent expenses and settlements feed, `/app/expenses` filters (group, category, role/involvement, search, local date range), and CSV export.
- **Insights & Visualizations** — Date-range, group, and currency-filtered analytics with 6-month spending charts, category & group breakdowns, member balance standings, and payer-to-participant Sankey flows.
- **Comments, Notifications & Web Push** — Expense comment threads notify involved group members (`COMMENT_ADDED`), alongside expense, settlement, and group join updates, with optional Web Push notifications (`/push-sw.js`).
- **Timezone-Aware Dates & Privacy** — Renders and filters dates in the caller's browser timezone (`Intl.DateTimeFormat`) and avoids exposing other members' email addresses in group/expense UI.
- **Security & Account Controls** — PostgreSQL-backed distributed rate limiting (`rate_limits`) on join and claim endpoints, JSON account export, and safe account deletion (transferring ownership or removing solo groups cleanly).

## Tech Stack

- **Framework**: Next.js 15 (`App Router`, React 18, TypeScript)
- **Database & ORM**: PostgreSQL + Prisma (`@prisma/client` `6.19.0`)
- **Authentication**: NextAuth v5 (`next-auth@5.0.0-beta.25`) with Google OAuth and Prisma database sessions
- **Styling & UI**: Tailwind CSS, Radix UI primitives (`Blade`, `Select`, `Tabs`, `AlertDialog`), `lucide-react`, `recharts`, `d3-sankey`, `next-themes`
- **PWA**: `next-pwa` (`/sw.js`, `/push-sw.js`)
- **Validation & Tests**: Zod v4 (`^4.1.13`), Node test runner via `tsx --test`
- **Package Manager**: Yarn 4 (`yarn@4.5.3`) on Node.js 26 (`26.x`)

## Local Setup

### 1. Prerequisites

- Node.js 26 (see `.nvmrc`)
- Corepack / Yarn 4.5.3 (`corepack enable`)
- A PostgreSQL database (e.g., Neon or Supabase)
- Google Cloud OAuth 2.0 Client ID and Client Secret

### 2. Install Dependencies

```bash
yarn install
```

### 3. Configure Environment Variables

Copy `.env.example` to `.env` and set your values:

```bash
cp .env.example .env
```

| Variable                       | Description                                                             |
| ------------------------------ | ----------------------------------------------------------------------- |
| `DATABASE_URL`                 | PostgreSQL connection string used at runtime and by Prisma migrations   |
| `NEXTAUTH_URL`                 | Base URL of the app (e.g. `http://localhost:3000`)                      |
| `NEXTAUTH_SECRET`              | Random secret for NextAuth session signing (`openssl rand -base64 32`)  |
| `GOOGLE_CLIENT_ID`             | Google OAuth 2.0 client ID                                              |
| `GOOGLE_CLIENT_SECRET`         | Google OAuth 2.0 client secret                                          |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Optional Web Push VAPID public key (`npx web-push generate-vapid-keys`) |
| `VAPID_PRIVATE_KEY`            | Optional Web Push VAPID private key                                     |
| `VAPID_SUBJECT`                | Contact URI for Web Push (e.g. `mailto:admin@splitmate.app`)            |

In Google Cloud Console, add `http://localhost:3000/api/auth/callback/google` as an authorized redirect URI for local development.

### 4. Apply Database Migrations

```bash
yarn db:generate
npx prisma migrate deploy
```

### 5. Run the Development Server

```bash
yarn dev
```

Open `http://localhost:3000` in your browser.

## Available Scripts

| Command             | Description                                     |
| ------------------- | ----------------------------------------------- |
| `yarn dev`          | Start Next.js in development mode               |
| `yarn build`        | Generate Prisma client and build for production |
| `yarn start`        | Start the production server                     |
| `yarn lint`         | Run ESLint via `next lint`                      |
| `yarn type-check`   | Run TypeScript type checking (`tsc --noEmit`)   |
| `yarn format`       | Format codebase with Prettier                   |
| `yarn format:check` | Check Prettier formatting                       |
| `yarn test`         | Run test suites in `tests/*.test.ts`            |

## Architecture Overview

- `src/app/` — App Router pages (`/` landing, `/public/auth/signin`, `/app/dashboard`, `/app/groups`, `/app/groups/[groupId]`, `/app/expenses`, `/app/insights`, `/app/settings`, `/app/join/[inviteCode]`, `/bind/[claimCode]`), route error boundaries (`error.tsx`), and REST API route handlers under `src/app/api/`.
- `src/components/` — Feature components organized by domain (`expenses`, `settlements`, `groups`, `dashboard`, `insights`, `settings`, `landing`, `layout`, `ui`).
- `src/lib/` — Core domain logic: split math (`split.ts`), integer-cent group balance & debt simplification (`balances.ts`), expense persistence (`expense-persistence.ts`), PostgreSQL distributed rate limiter (`rate-limit.ts`), timezone-safe date helpers (`date.ts`), notifications (`notifications.ts`, `push.ts`), auth (`auth.ts`), Prisma singleton (`prisma.ts`), and currency/UPI helpers (`utils.ts`).
- `prisma/` — `schema.prisma` and consolidated SQL migration under `prisma/migrations/20261209000000_init/migration.sql`.
- `tests/` — Automated unit, integration, and UI/API test suites (`split-and-simplify.test.ts`, `balances-integration.test.ts`, `claim-and-security.test.ts`, `enhancements-e2e.test.ts`, `ui-routes-e2e.test.ts`).

## Testing

```bash
yarn test
```

> Note: `tests/balances-integration.test.ts`, `tests/claim-and-security.test.ts`, `tests/enhancements-e2e.test.ts`, and parts of `tests/ui-routes-e2e.test.ts` connect to the PostgreSQL database configured in `.env`. Use a development or test database, never production data.

## Deployment

`vercel.json` is configured with `yarn vercel-build` (`prisma generate && prisma migrate deploy && next build`). Configure the variables from `.env.example` in your hosting environment before deploying.

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](./CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md) before opening a pull request.

## Security

To report a security vulnerability privately, see [SECURITY.md](./SECURITY.md).

## License

Licensed under the [GNU General Public License v3.0](./LICENSE).
