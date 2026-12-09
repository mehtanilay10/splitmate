import NextAuth from 'next-auth'
import Google from 'next-auth/providers/google'
import { PrismaAdapter } from '@auth/prisma-adapter'
import { prisma } from '@/lib/prisma'
// Using the `auth` function returned by NextAuth below to get server session

export const { handlers, signIn, signOut, auth } = NextAuth({
  adapter: PrismaAdapter(prisma),
  trustHost: true,
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
  ],
  pages: {
    signIn: '/public/auth/signin',
  },
  useSecureCookies: process.env.NEXTAUTH_URL?.startsWith('https://') ?? false,
  callbacks: {
    authorized({ auth, request: { nextUrl } }) {
      const isLoggedIn = !!auth?.user
      const isOnProtected =
        nextUrl.pathname.startsWith('/dashboard') ||
        nextUrl.pathname.startsWith('/groups') ||
        nextUrl.pathname.startsWith('/transactions') ||
        nextUrl.pathname.startsWith('/insights') ||
        nextUrl.pathname.startsWith('/settings') ||
        nextUrl.pathname.startsWith('/join') ||
        nextUrl.pathname.startsWith('/bind')
      const isOnAuth = nextUrl.pathname.startsWith('/public/auth')
      const isOnHome = nextUrl.pathname === '/'

      if (isOnProtected) {
        if (isLoggedIn) return true
        return false
      } else if (isLoggedIn && (isOnAuth || isOnHome)) {
        return Response.redirect(new URL('/dashboard', nextUrl))
      }
      return true
    },
    session({ session, user }) {
      session.user.id = user.id
      return session
    },
    redirect({ url, baseUrl }) {
      if (url.startsWith('/') && !url.startsWith('//')) {
        return `${baseUrl}${url}`
      }
      try {
        const parsed = new URL(url)
        if (parsed.origin === baseUrl) return url
      } catch {
        // Ignore malformed redirect URLs and fall back to dashboard
      }
      return `${baseUrl}/dashboard`
    },
  },
  session: {
    strategy: 'database',
  },
})

export async function getServerAuthUser() {
  try {
    const session = await auth()
    return session?.user ?? null
  } catch {
    return null
  }
}
