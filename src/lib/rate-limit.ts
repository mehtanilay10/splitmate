import { prisma } from '@/lib/prisma'

type RateLimitBucket = {
  count: number
  resetAt: number
}

const globalForRateLimit = globalThis as unknown as {
  rateLimitBuckets?: Map<string, RateLimitBucket>
}

const buckets = globalForRateLimit.rateLimitBuckets ?? new Map<string, RateLimitBucket>()
if (!globalForRateLimit.rateLimitBuckets) {
  globalForRateLimit.rateLimitBuckets = buckets
}

const IPV4_OR_V6_RE = /^[0-9a-fA-F:.]{3,45}$/

/**
 * Extract client IP preferring platform-verified proxy headers that cannot be
 * spoofed by end users, falling back to `x-forwarded-for`.
 */
export function getClientIp(request: Request): string {
  const vercelIp = request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim()
  if (vercelIp && IPV4_OR_V6_RE.test(vercelIp)) return vercelIp

  const cfIp = request.headers.get('cf-connecting-ip')?.trim()
  if (cfIp && IPV4_OR_V6_RE.test(cfIp)) return cfIp

  const realIp = request.headers.get('x-real-ip')?.trim()
  if (realIp && IPV4_OR_V6_RE.test(realIp)) return realIp

  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) {
    // Use the rightmost entry added by the closest reverse proxy if multiple exist
    const parts = forwarded
      .split(',')
      .map((s) => s.trim())
      .filter((s) => IPV4_OR_V6_RE.test(s))
    if (parts.length > 0) {
      return parts[parts.length - 1]
    }
  }

  return 'unknown'
}

export function checkRateLimit(
  key: string,
  limit = 30,
  windowMs = 60_000
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const now = Date.now()
  const existing = buckets.get(key)

  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    if (buckets.size > 5000) {
      for (const [k, v] of buckets.entries()) {
        if (v.resetAt <= now) buckets.delete(k)
      }
    }
    return {
      allowed: true,
      remaining: limit - 1,
      retryAfterSeconds: Math.ceil(windowMs / 1000),
    }
  }

  existing.count += 1
  if (existing.count > limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    }
  }

  return {
    allowed: true,
    remaining: limit - existing.count,
    retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
  }
}

/**
 * Distributed rate limiter backed by PostgreSQL (`rate_limits` table) so limits
 * enforce consistently across serverless instances, with in-memory fallback.
 */
export async function checkDistributedRateLimit(
  key: string,
  limit = 30,
  windowMs = 60_000
): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number }> {
  const nowMs = Date.now()
  const now = new Date(nowMs)
  const newResetAt = new Date(nowMs + windowMs)

  try {
    const rows = await prisma.$queryRaw<Array<{ count: number; resetAt: Date }>>`
      INSERT INTO "rate_limits" ("key", "count", "reset_at")
      VALUES (${key}, 1, ${newResetAt})
      ON CONFLICT ("key") DO UPDATE
      SET
        "count" = CASE
          WHEN "rate_limits"."reset_at" <= ${now} THEN 1
          ELSE "rate_limits"."count" + 1
        END,
        "reset_at" = CASE
          WHEN "rate_limits"."reset_at" <= ${now} THEN ${newResetAt}
          ELSE "rate_limits"."reset_at"
        END
      RETURNING "count", "reset_at" AS "resetAt"
    `

    if (Math.random() < 0.02) {
      void prisma.$executeRaw`DELETE FROM "rate_limits" WHERE "reset_at" <= ${now}`.catch(() => {})
    }

    const row = rows[0]
    if (!row) {
      return checkRateLimit(key, limit, windowMs)
    }

    const resetAtMs = new Date(row.resetAt).getTime()
    const retryAfterSeconds = Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000))
    const count = Number(row.count)

    if (count > limit) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds,
      }
    }

    return {
      allowed: true,
      remaining: Math.max(0, limit - count),
      retryAfterSeconds,
    }
  } catch (err) {
    console.warn('Distributed rate-limit check failed; falling back to in-memory limiter:', err)
    return checkRateLimit(key, limit, windowMs)
  }
}
