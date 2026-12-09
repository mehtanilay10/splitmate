import Link from 'next/link'
import { BrandMark } from '@/components/brand-mark'
import { SiteFooter } from '@/components/layout/site-footer'
import { SimpleThemeToggle } from '@/components/ui/theme-toggle'

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border/80 bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <BrandMark href="/" />
          <div className="flex items-center gap-3">
            <SimpleThemeToggle />
            <Link
              href="/public/auth/signin"
              className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Sign in
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <SiteFooter />
    </div>
  )
}
