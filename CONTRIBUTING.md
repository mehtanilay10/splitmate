# Contributing to SplitMate

Thank you for your interest in contributing to SplitMate.

## Development setup

1. Fork the repository and clone your fork.
2. Ensure you are running Node.js 26 (`.nvmrc`) with Corepack enabled so Yarn 4.5.3 is active:
   ```bash
   corepack enable
   yarn install
   ```
3. Copy `.env.example` to `.env` and configure a local or development PostgreSQL database and Google OAuth credentials. Never commit `.env` or any real secrets.
4. Generate the Prisma client and apply migrations:
   ```bash
   yarn db:generate
   npx prisma migrate deploy
   ```

## Pre-commit hooks & code style

This repository uses **Husky** and **lint-staged** to automatically run `eslint --fix` and `prettier --write` on staged files during `git commit`.

You can also run checks manually at any time:

```bash
yarn format:check
yarn lint
yarn type-check
yarn test
yarn build
```

## Pull request checklist

- Keep changes focused and scoped to the issue or feature.
- Do not include `.env` files, API keys, or personal data in commits.
- Ensure `yarn type-check`, `yarn lint`, `yarn format:check`, and `yarn test` pass before opening a pull request.
- For UI changes, follow the existing Tailwind CSS design tokens, theme variables in [`src/app/globals.css`](./src/app/globals.css), and slide-over Blade patterns.
- For database changes, validate `prisma/schema.prisma` and include a safe SQL migration under `prisma/migrations/`.

## Reporting bugs & proposing features

Open a GitHub issue with clear reproduction steps, expected vs. actual behavior, and environment details. For security-sensitive bugs, please follow [SECURITY.md](./SECURITY.md) instead of filing a public issue.
