'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { signOut } from 'next-auth/react'
import { BarChart3, CreditCard, Home, LogOut, Menu, Settings, Users } from 'lucide-react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { NotificationBell } from '@/components/ui/notification-bell'
import { InstallAppButton } from '@/components/ui/install-prompt'
import { SimpleThemeToggle } from '@/components/ui/theme-toggle'
import { BrandMark } from '@/components/brand-mark'
import { SiteFooter } from '@/components/layout/site-footer'
import { cn } from '@/lib/utils'

interface User {
  id: string
  name?: string | null
  email?: string | null
  image?: string | null
}

interface AppShellProps {
  children: React.ReactNode
  user: User
  initialUnreadCount?: number
}

const navigation = [
  { name: 'Dashboard', href: '/dashboard', icon: Home },
  { name: 'Groups', href: '/groups', icon: Users },
  { name: 'Transactions', href: '/transactions', icon: CreditCard },
  { name: 'Insights', href: '/insights', icon: BarChart3 },
  { name: 'Settings', href: '/settings', icon: Settings },
]

function isRouteActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`)
}

function getInitials(user: User): string {
  if (user.name) {
    return user.name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((n) => n[0])
      .join('')
      .toUpperCase()
  }
  return user.email?.[0]?.toUpperCase() || 'U'
}

function NavigationItem({
  item,
  isActive,
  collapsed = false,
  onNavigate,
  className,
}: {
  item: (typeof navigation)[0]
  isActive: boolean
  collapsed?: boolean
  onNavigate?: () => void
  className?: string
}) {
  const Icon = item.icon

  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      title={collapsed ? item.name : undefined}
      aria-current={isActive ? 'page' : undefined}
      aria-label={collapsed ? item.name : undefined}
      className={cn(
        'group relative flex min-h-9 items-center rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        collapsed && 'justify-center px-0',
        isActive
          ? 'bg-surface-raised text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-primary'
          : 'text-muted-foreground hover:bg-surface-raised/60 hover:text-foreground',
        className
      )}
    >
      <Icon
        className={cn(
          'h-4 w-4 shrink-0 transition-colors',
          collapsed ? '' : 'mr-2.5',
          isActive ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground'
        )}
        strokeWidth={1.5}
        aria-hidden="true"
      />
      {!collapsed && <span>{item.name}</span>}
    </Link>
  )
}

function Sidebar({
  collapsed = false,
  onNavigate,
  className,
}: {
  collapsed?: boolean
  onNavigate?: () => void
  className?: string
}) {
  const pathname = usePathname()

  return (
    <div className={cn('flex h-full flex-col border-r border-border/80 bg-surface', className)}>
      <nav aria-label="Main" className={cn('flex-1 space-y-1 py-4', collapsed ? 'px-2' : 'px-4')}>
        {navigation.map((item) => (
          <NavigationItem
            key={item.name}
            item={item}
            isActive={isRouteActive(pathname, item.href)}
            collapsed={collapsed}
            onNavigate={onNavigate}
          />
        ))}
      </nav>
    </div>
  )
}

function UserProfileMenu({ user }: { user: User }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-10 gap-2.5 rounded-lg px-2 hover:bg-accent/60"
          aria-label="User menu"
        >
          <Avatar className="h-7 w-7 shrink-0">
            <AvatarImage src={user.image || ''} alt={user.name || ''} />
            <AvatarFallback className="text-[11px] font-medium">{getInitials(user)}</AvatarFallback>
          </Avatar>
          <span className="hidden max-w-28 truncate text-sm font-medium text-foreground sm:inline sm:max-w-36">
            {user.name || 'Account'}
          </span>
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="font-normal">
          <div className="flex flex-col space-y-1">
            <p className="truncate text-sm font-medium text-foreground">{user.name || 'Account'}</p>
            {user.email && <p className="truncate text-xs text-muted-foreground">{user.email}</p>}
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/settings" className="cursor-pointer">
            <Settings className="mr-2 h-4 w-4" aria-hidden="true" />
            <span>Settings</span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() => signOut({ callbackUrl: '/' })}
          className="cursor-pointer text-destructive focus:text-destructive"
        >
          <LogOut className="mr-2 h-4 w-4" aria-hidden="true" />
          <span>Sign out</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function MobileBottomNav() {
  const pathname = usePathname()

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border/80 bg-surface/95 pb-[env(safe-area-inset-bottom,0px)] backdrop-blur-md lg:hidden"
    >
      <div className="grid h-16 grid-cols-5">
        {navigation.map((item) => {
          const isActive = isRouteActive(pathname, item.href)
          const Icon = item.icon

          return (
            <Link
              key={item.name}
              href={item.href}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'relative flex min-h-11 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                isActive
                  ? 'text-foreground before:absolute before:top-0 before:h-0.5 before:w-8 before:rounded-full before:bg-primary'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Icon
                className={cn('h-4 w-4', isActive && 'text-primary')}
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <span>{item.name}</span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}

export function AppShell({ children, user, initialUnreadCount = 0 }: AppShellProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)

  useEffect(() => {
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch((err) => {
        console.warn('Service worker registration failed:', err)
      })
    }
    const stored = window.localStorage.getItem('splitmate-sidebar-collapsed')
    if (stored === '1') setSidebarCollapsed(true)
  }, [])

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev
      window.localStorage.setItem('splitmate-sidebar-collapsed', next ? '1' : '0')
      return next
    })
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-40 shrink-0 border-b border-border/80 bg-background/90 pt-[env(safe-area-inset-top,0px)] backdrop-blur-md">
        <div className="flex h-16 items-center justify-between px-4 lg:px-6">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="hidden h-9 w-9 lg:inline-flex"
              onClick={toggleSidebar}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!sidebarCollapsed}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              <Menu className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            </Button>
            <BrandMark href="/dashboard" />
          </div>

          <div className="flex items-center gap-2">
            <InstallAppButton />
            <SimpleThemeToggle />
            <NotificationBell initialUnreadCount={initialUnreadCount} />
            <UserProfileMenu user={user} />
          </div>
        </div>
      </header>

      <div className="flex min-w-0 flex-1">
        <div
          className={cn(
            'hidden transition-[width] duration-200 ease-editorial lg:fixed lg:bottom-0 lg:left-0 lg:top-16 lg:flex lg:flex-col',
            sidebarCollapsed ? 'lg:w-16' : 'lg:w-64'
          )}
        >
          <Sidebar collapsed={sidebarCollapsed} />
        </div>

        <div
          className={cn(
            'flex min-w-0 flex-1 flex-col transition-[padding] duration-200 ease-editorial',
            sidebarCollapsed ? 'lg:pl-16' : 'lg:pl-64'
          )}
        >
          <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
            <div className="mx-auto max-w-6xl">{children}</div>
          </main>
          <SiteFooter className="pb-16 lg:pb-0" containerClassName="lg:px-8" />
        </div>
      </div>

      <MobileBottomNav />
    </div>
  )
}
