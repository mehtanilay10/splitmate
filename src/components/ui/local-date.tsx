'use client'

import { useEffect, useState } from 'react'

interface LocalDateProps {
  date: string | Date
  options?: Intl.DateTimeFormatOptions
}

const DEFAULT_OPTIONS: Intl.DateTimeFormatOptions = {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
}

function formatInZone(date: string | Date, options: Intl.DateTimeFormatOptions, timeZone?: string) {
  const d = typeof date === 'string' ? new Date(date) : date
  if (isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat('en-IN', timeZone ? { ...options, timeZone } : options).format(d)
}

/**
 * Renders a timestamp formatted in the user's browser timezone after hydration
 * so SSR (UTC) and client never disagree on the calendar date.
 */
export function LocalDate({ date, options = DEFAULT_OPTIONS }: LocalDateProps) {
  const [formatted, setFormatted] = useState<string>(() => formatInZone(date, options, 'UTC'))

  useEffect(() => {
    setFormatted(formatInZone(date, options))
  }, [date, options])

  return <span suppressHydrationWarning>{formatted}</span>
}
