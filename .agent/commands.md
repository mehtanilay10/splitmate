# Commands & Verification

## Everyday

```bash
yarn dev              # next dev (PWA disabled in dev)
yarn build            # prisma generate + next build (what Vercel runs via vercel-build)
yarn start            # production server after build
yarn type-check       # tsc --noEmit
yarn lint             # next lint
yarn test             # tsx --test tests/*.test.ts
yarn format           # prettier --write .
```

## Database

```bash
yarn db:generate      # regenerate Prisma client
yarn db:push          # push schema (dev shortcut)
yarn db:migrate       # create/apply migration
yarn db:seed          # seed data
yarn db:studio        # Prisma Studio
```

Env: `.env` holds `DATABASE_URL`, Google OAuth creds, VAPID keys, etc.
Never commit `.env`.

## Before considering work done

1. `yarn type-check` — must pass. If you see stale errors about moved
   routes, delete `.next/types` and re-run.
2. `yarn lint` — zero warnings expected.
3. `yarn test` — 24 tests; all must pass.
4. `yarn build` — full production build incl. PWA compile.

## Gotchas

- **Stale generated types**: after route moves/renames, `.next/types` can
  hold old paths → phantom type errors. `rm -rf .next/types` then re-run
  `yarn type-check`.
- **PWA caching**: `sw.js` caches aggressively; after UI changes users may
  need a hard refresh / reinstall to see updates.
- **Fonts are self-hosted** (`src/app/fonts/`): do not reintroduce
  `next/font/google` — it breaks Vercel builds when the font fetch fails.
- **Icons**: `public/icons/*.png` are generated — edit the SVG in
  `scripts/generate-icons.mjs` and rerun `node scripts/generate-icons.mjs`
  rather than editing PNGs.
- **Service worker + auth**: `/api/*` and private pages are `NetworkOnly`
  in `next.config.js` runtimeCaching — keep that if adding routes.
