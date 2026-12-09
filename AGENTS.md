# SplitMate — Agent Guide

AI-agent documentation lives in [`.agent/`](./.agent/README.md):

- [.agent/overview.md](./.agent/overview.md) — product, stack, domain rules
- [.agent/architecture.md](./.agent/architecture.md) — routes, APIs, data flow
- [.agent/conventions.md](./.agent/conventions.md) — code/UI/data conventions
- [.agent/commands.md](./.agent/commands.md) — commands, verification, gotchas

## Non-negotiables

- App routes have **no `/app` prefix** — the authenticated area is the
  `(app)` route group. Keep `middleware.ts` and `src/lib/auth.ts` in sync.
- Verify with `yarn type-check && yarn lint && yarn test && yarn build`.
- Update loading skeletons when layouts change.
- Never commit secrets; `.env` is local only.
