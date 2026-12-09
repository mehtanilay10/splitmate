# Conventions

## Code style

- TypeScript strict; functional components; `'use client'` only where needed
- Prettier + ESLint run via **lint-staged on commit** (husky) — commits will
  auto-fix formatting; don't fight it
- No comments unless they explain non-obvious _why_; match surrounding style
- Compact code: collapse duplicate branches, avoid nesting

## UI conventions

- Tailwind utility classes; design tokens via CSS vars (`bg-surface`,
  `text-muted-foreground`, `border-border`, `text-primary`, …) — prefer
  tokens over raw colors so light/dark themes work
- Money: always `formatCurrency(amount, currency)` from `src/lib/utils.ts`
  (`.num` + `font-mono` classes for numeric alignment)
- Dates: `toLocalDateInputValue` / locale formatting helpers in
  `src/lib/date.ts` — avoid raw `toISOString().slice()` for display
- Loading states: every page/section has a `loading.tsx` or inline
  `Skeleton` — **update skeletons when you change layout** (responsive:
  mobile cards vs desktop tables use `md:hidden` / `hidden md:block`)
- Empty states: dashed-border centered block with icon + CTA (see
  transactions tab for the pattern)
- Mobile-first: verify layouts at small widths; bottom nav + safe-area
  insets are handled by `AppShell`

## Data conventions

- Prisma models in `prisma/schema.prisma`; migrations via
  `yarn db:migrate` (dev) — `vercel-build` runs `migrate deploy`
- Never derive offline users from balances — query `prisma.offlineUser`
  directly (balances can silently fail)
- Client components receive plain serializable props from server components
  (Dates → ISO strings)
- `useFieldArray`/forms that depend on async participant lists need a `key`
  that changes when the list changes (see `add-expense-dialog.tsx`)

## Routing conventions

- URLs have **no `/app` prefix** (route group `(app)`); never hardcode
  `/app/...` — grep before adding links
- After adding a top-level app route, update: `middleware.ts`,
  `src/lib/auth.ts` `authorized()`, `MobileBottomNav`/`navigation` in
  `app-shell.tsx` if it belongs in nav, `next.config.js` PWA runtimeCaching
  private-pages pattern, and the matching `loading.tsx`

## Git

- Commit style: short imperative summary; repo has a single `master` branch
- Pre-commit hook formats staged files — expect the commit to include
  prettier/eslint fixes
