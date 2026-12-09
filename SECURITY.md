# Security Policy

## Supported versions

Security fixes are applied to the `master` branch.

## Reporting a vulnerability

Please **do not** report security vulnerabilities through public GitHub issues.

Instead, report vulnerabilities privately to the repository maintainer via GitHub Security Advisories ("Report a vulnerability" in the repository's **Security** tab) or by contacting the maintainer directly at the email listed in git commit metadata (`mehtanilay10@live.in`).

Include as much detail as possible:

- Affected route, API endpoint, or component
- Steps to reproduce or proof-of-concept request
- Potential impact (e.g., unauthorized group access, balance manipulation, OAuth redirect bypass, secret exposure)

We will acknowledge receipt and work on a fix before any public disclosure.

## Security practices in SplitMate

- **Authentication**: Google OAuth only with database-backed NextAuth sessions (`PrismaAdapter`).
- **Authorization**: Group membership and role (`OWNER`, `ADMIN`, `MEMBER`) are verified server-side on API routes.
- **Database integrity**: PostgreSQL `CHECK` constraints ensure each expense payer, participant, and settlement party references exactly one identity (registered user or offline participant).
- **Rate limiting**: Invite joining and offline claim endpoints enforce IP/account rate limits (`src/lib/rate-limit.ts`).
- **Offline caching**: Private `/app/*`, `/bind/*`, and `/api/*` routes are configured as `NetworkOnly` in the PWA service worker.
