/**
 * Date and timezone helpers.
 *
 * Calendar dates from `<input type="date">` (`YYYY-MM-DD`) are anchored at local
 * noon when converted to instants so they never drift across day boundaries
 * when formatted in the user's browser timezone.
 */

const DATE_INPUT_RE = /^(\d{4})-(\d{2})-(\d{2})$/

/**
 * Format a Date or ISO string as `YYYY-MM-DD` in the caller's local timezone.
 */
export function toLocalDateInputValue(input: Date | string = new Date()): string {
  const d = typeof input === 'string' ? new Date(input) : input
  if (isNaN(d.getTime())) return ''
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/**
 * Convert a `YYYY-MM-DD` string into an ISO timestamp at local noon in the
 * browser's timezone.
 */
export function localDateInputToIso(dateStr: string): string {
  const match = DATE_INPUT_RE.exec(dateStr.trim())
  if (!match) {
    const parsed = new Date(dateStr)
    return isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString()
  }
  const [, y, m, d] = match
  return new Date(Number(y), Number(m) - 1, Number(d), 12, 0, 0, 0).toISOString()
}

/**
 * Convert a `YYYY-MM-DD` string to start-of-day (`00:00:00.000`) ISO string in
 * the browser's local timezone.
 */
export function localStartOfDayIso(dateStr: string): string {
  const match = DATE_INPUT_RE.exec(dateStr.trim())
  if (!match) return dateStr
  const [, y, m, d] = match
  return new Date(Number(y), Number(m) - 1, Number(d), 0, 0, 0, 0).toISOString()
}

/**
 * Convert a `YYYY-MM-DD` string to end-of-day (`23:59:59.999`) ISO string in
 * the browser's local timezone.
 */
export function localEndOfDayIso(dateStr: string): string {
  const match = DATE_INPUT_RE.exec(dateStr.trim())
  if (!match) return dateStr
  const [, y, m, d] = match
  return new Date(Number(y), Number(m) - 1, Number(d), 23, 59, 59, 999).toISOString()
}

/**
 * Return the browser's IANA timezone name (or `'UTC'` during SSR).
 */
export function getUserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

/**
 * Validate an IANA timezone name, falling back to `'UTC'` if invalid.
 */
export function resolveSafeTimeZone(tz?: string | null): string {
  if (!tz) return 'UTC'
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz })
    return tz
  } catch {
    return 'UTC'
  }
}

/**
 * Format an instant (`Date | string`) into a `YYYY-MM` key in the specified IANA
 * timezone.
 */
export function getYearMonthInTimeZone(date: Date | string, timeZone: string): string {
  const d = typeof date === 'string' ? new Date(date) : date
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(d)
  const year = parts.find((p) => p.type === 'year')?.value ?? '1970'
  const month = parts.find((p) => p.type === 'month')?.value ?? '01'
  return `${year}-${month}`
}

/**
 * Parse a bare `YYYY-MM-DD` string at start or end of day in a specific IANA
 * timezone (never using server-local time).
 */
export function zonedDateRangeBound(
  dateStr: string,
  bound: 'start' | 'end',
  timeZone: string
): Date | null {
  const match = DATE_INPUT_RE.exec(dateStr.trim())
  if (!match) {
    const parsed = new Date(dateStr)
    return isNaN(parsed.getTime()) ? null : parsed
  }

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const h = bound === 'start' ? 0 : 23
  const min = bound === 'start' ? 0 : 59
  const s = bound === 'start' ? 0 : 59
  const ms = bound === 'start' ? 0 : 999

  // Initial UTC guess, then adjust by the timezone's offset at that instant.
  const utcGuess = Date.UTC(year, month - 1, day, h, min, s, ms)
  const offset = getTimeZoneOffsetMs(new Date(utcGuess), timeZone)
  const adjusted = new Date(utcGuess - offset)
  // Re-check offset once in case the guess crossed a DST transition.
  const offset2 = getTimeZoneOffsetMs(adjusted, timeZone)
  return offset2 === offset ? adjusted : new Date(utcGuess - offset2)
}

function getTimeZoneOffsetMs(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)

  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0)
  const asUtc = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    get('second'),
    date.getUTCMilliseconds()
  )
  return asUtc - date.getTime()
}
