import { cn } from '@/lib/utils'

interface SiteFooterProps {
  className?: string
  containerClassName?: string
}

export function SiteFooter({ className, containerClassName }: SiteFooterProps) {
  const year = new Date().getFullYear()

  return (
    <footer className={cn('border-t border-border/80 bg-surface', className)}>
      <div
        className={cn(
          'mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-6 text-center text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:text-left',
          containerClassName
        )}
      >
        <p>&copy; {year} SplitMate. All rights reserved.</p>
        <p>
          Made with{' '}
          <span role="img" aria-label="love">
            ❤️
          </span>{' '}
          by{' '}
          <a
            href="https://mnilay.com"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-foreground underline-offset-4 transition-colors hover:text-primary hover:underline"
          >
            Nilay Mehta
          </a>
        </p>
      </div>
    </footer>
  )
}
