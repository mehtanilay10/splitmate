import { redirect } from 'next/navigation'
import Link from 'next/link'
import { auth } from '@/lib/auth'
import { HeroSection } from '@/components/landing/hero-section'
import { FeaturesSection } from '@/components/landing/features-section'
import { HowItWorksSection } from '@/components/landing/how-it-works-section'
import { ScreenshotSection } from '@/components/landing/screenshot-section'
import { FaqSection } from '@/components/landing/faq-section'
import { CtaSection } from '@/components/landing/cta-section'
import { BrandMark } from '@/components/brand-mark'
import { SiteFooter } from '@/components/layout/site-footer'
import { SimpleThemeToggle } from '@/components/ui/theme-toggle'

export default async function HomePage() {
  const session = await auth()

  if (session?.user) {
    redirect('/dashboard')
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border/80 bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-8">
            <BrandMark href="/" />
            <nav
              aria-label="Primary"
              className="hidden items-center gap-6 text-sm text-muted-foreground md:flex"
            >
              <a href="#features" className="transition-colors hover:text-foreground">
                Capabilities
              </a>
              <a href="#how-it-works" className="transition-colors hover:text-foreground">
                Workflow
              </a>
              <a href="#split-preview" className="transition-colors hover:text-foreground">
                Split preview
              </a>
              <a href="#faq" className="transition-colors hover:text-foreground">
                FAQ
              </a>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <SimpleThemeToggle />
            <Link
              href="/public/auth/signin"
              className="inline-flex text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Sign in
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <HeroSection />
        <FeaturesSection />
        <HowItWorksSection />
        <ScreenshotSection />
        <FaqSection />
        <CtaSection />
      </main>

      <SiteFooter />
    </div>
  )
}
