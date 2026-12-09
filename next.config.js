const withPWA = require('next-pwa')({
  dest: 'public',
  disable: process.env.NODE_ENV === 'development',
  register: true,
  skipWaiting: true,
  fallbacks: {
    document: '/offline',
  },
  runtimeCaching: [
    {
      // Never cache NextAuth or any authenticated API responses
      urlPattern: /\/api\/.*/i,
      handler: 'NetworkOnly',
      options: {
        cacheName: 'api-network-only',
      },
    },
    {
      // Never cache authenticated private app pages or bind pages
      urlPattern: /\/(dashboard|groups|transactions|insights|settings|join|bind)(\/|$)/i,
      handler: 'NetworkOnly',
      options: {
        cacheName: 'private-pages-network-only',
      },
    },
    {
      // Cache Next.js static build assets safely
      urlPattern: /\/_next\/static\/.*/i,
      handler: 'CacheFirst',
      options: {
        cacheName: 'next-static-assets',
        expiration: {
          maxEntries: 100,
          maxAgeSeconds: 30 * 24 * 60 * 60,
        },
      },
    },
    {
      // Cache public icons, manifest, and offline shell
      urlPattern: /\/(icons\/.*|manifest\.webmanifest|offline)$/i,
      handler: 'StaleWhileRevalidate',
      options: {
        cacheName: 'public-shell-assets',
        expiration: {
          maxEntries: 50,
          maxAgeSeconds: 7 * 24 * 60 * 60,
        },
      },
    },
  ],
  publicExcludes: ['!robots.txt', '!sitemap.xml'],
  buildExcludes: [/middleware-manifest\.json$/, /app-build-manifest\.json$/],
})

/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: false,
  },
  eslint: {
    ignoreDuringBuilds: false,
  },
  transpilePackages: ['next-pwa'],
  experimental: {
    optimizePackageImports: [
      'lucide-react',
      'recharts',
      'date-fns',
      '@radix-ui/react-icons',
      '@radix-ui/react-accordion',
      '@radix-ui/react-alert-dialog',
      '@radix-ui/react-avatar',
      '@radix-ui/react-checkbox',
      '@radix-ui/react-dialog',
      '@radix-ui/react-dropdown-menu',
      '@radix-ui/react-label',
      '@radix-ui/react-select',
      '@radix-ui/react-slot',
      '@radix-ui/react-switch',
      '@radix-ui/react-tabs',
      '@radix-ui/react-toast',
    ],
  },
}

module.exports = withPWA(nextConfig)
