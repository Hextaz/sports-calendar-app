// https://nuxt.com/docs/api/configuration/nuxt-config
const publicReadCache = { 'cache-control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600' };

export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  modules: ['@nuxt/ui', 'nuxt-auth-utils', '@vite-pwa/nuxt'],
  css: ['~/assets/css/main.css'],
  devtools: { enabled: false },

  app: {
    head: {
      htmlAttrs: { lang: 'fr' },
      title: 'Sports Calendar',
      meta: [
        { name: 'description', content: 'Ton programme sport & esport : F1, foot, rugby, biathlon, LoL, RL, CoD… dans un seul calendrier.' },
        { name: 'theme-color', content: '#FFFFFF' },
      ],
      link: [{ rel: 'icon', type: 'image/svg+xml', href: '/icon.svg' }],
    },
  },

  // Light theme only in v1 (docs/design/README.md). Inter is bundled through
  // @fontsource/inter (main.css): no third-party font download at build or run time.
  ui: { fonts: false, colorMode: false },

  runtimeConfig: {
    databaseUrl: '',
    session: { maxAge: 60 * 60 * 24 * 90 },
    oauth: {
      discord: { clientId: '', clientSecret: '' },
      google: { clientId: '', clientSecret: '' },
    },
    public: {
      appUrl: 'http://localhost:3000',
      appName: 'Sports Calendar',
      authProviders: '',
    },
  },

  routeRules: {
    '/api/catalog/**': { headers: publicReadCache },
    '/api/events': { headers: publicReadCache },
  },

  nitro: {
    compressPublicAssets: true,
  },

  pwa: {
    registerType: 'autoUpdate',
    manifest: {
      name: 'Sports Calendar',
      short_name: 'SportsCal',
      description: 'Ton programme sport & esport dans un seul calendrier',
      lang: 'fr',
      theme_color: '#FFFFFF',
      background_color: '#F8FAFC',
      display: 'standalone',
      start_url: '/',
      icons: [
        { src: '/pwa-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/pwa-512.png', sizes: '512x512', type: 'image/png' },
        { src: '/pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    workbox: {
      navigateFallback: null,
      globPatterns: ['**/*.{js,css,svg,png,ico,woff2}'],
      navigateFallbackDenylist: [/^\/api\//, /^\/auth\//, /^\/ics\//],
      runtimeCaching: [
        {
          urlPattern: ({ url }: { url: URL }) => url.pathname.startsWith('/api/events') || url.pathname.startsWith('/api/catalog'),
          handler: 'NetworkFirst',
          options: { cacheName: 'api-read', networkTimeoutSeconds: 4, expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 } },
        },
      ],
    },
    client: { installPrompt: true },
    devOptions: { enabled: false },
  },

  typescript: { strict: true },
});
