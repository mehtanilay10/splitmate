import { auth } from '@/lib/auth'

export default auth((req) => {
  const { nextUrl } = req
  const isLoggedIn = !!req.auth

  const isOnAuth = nextUrl.pathname.startsWith('/public/auth')
  const isOnHome = nextUrl.pathname === '/'
  const isOnApi = nextUrl.pathname.startsWith('/api')

  // Allow API routes to pass through (API routes enforce their own auth checks)
  if (isOnApi) {
    return
  }

  // Protected routes (app pages and /bind/* claim routes)
  const isOnProtectedRoute =
    nextUrl.pathname.startsWith('/dashboard') ||
    nextUrl.pathname.startsWith('/groups') ||
    nextUrl.pathname.startsWith('/transactions') ||
    nextUrl.pathname.startsWith('/insights') ||
    nextUrl.pathname.startsWith('/settings') ||
    nextUrl.pathname.startsWith('/join') ||
    nextUrl.pathname.startsWith('/bind')

  // Redirect unauthenticated users trying to access protected routes
  if (isOnProtectedRoute && !isLoggedIn) {
    const callbackUrl = encodeURIComponent(nextUrl.pathname + nextUrl.search)
    return Response.redirect(new URL(`/public/auth/signin?callbackUrl=${callbackUrl}`, nextUrl))
  }

  // Redirect authenticated users away from auth pages and home
  if (isLoggedIn && (isOnAuth || isOnHome)) {
    return Response.redirect(new URL('/dashboard', nextUrl))
  }
})

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder
     */
    '/((?!api|_next/static|_next/image|favicon.ico|public).*)',
  ],
}
