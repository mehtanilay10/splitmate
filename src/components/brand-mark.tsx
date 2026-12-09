import Link from 'next/link'
import { cn } from '@/lib/utils'

interface BrandMarkProps {
  href?: string
  compact?: boolean
  className?: string
}

export function SplitMateGlyph({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn('h-5 w-5 shrink-0 text-foreground', className)}
    >
      <rect x="3" y="4" width="7" height="16" rx="1.5" fill="currentColor" fillOpacity="0.9" />
      <rect x="13" y="4" width="8" height="9" rx="1.5" fill="currentColor" fillOpacity="0.35" />
      <rect x="13" y="16" width="8" height="4" rx="1.25" className="fill-primary" />
    </svg>
  )
}

export function BrandMark({ href = '/', compact = false, className }: BrandMarkProps) {
  const inner = (
    <span className={cn('inline-flex select-none items-center gap-2.5', className)}>
      <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border/80 bg-surface-raised/70">
        <SplitMateGlyph className="h-4 w-4" />
      </span>
      {!compact && (
        <span className="text-base font-medium tracking-tight text-foreground">SplitMate</span>
      )}
    </span>
  )

  if (!href) return inner

  return (
    <Link
      href={href}
      className="inline-flex items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {inner}
    </Link>
  )
}
