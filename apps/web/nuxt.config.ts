// https://nuxt.com/docs/api/configuration/nuxt-config
import { markServedFromCache, offlineDataRoute, offlinePageRoute } from '@sc/shared';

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
  // Icons used by the app are bundled with it: offline, a component rendered in the browser cannot fetch
  // them from /api/_nuxt_icon (#35, PRE-19).
  icon: { clientBundle: { scan: true } },

  // The session is loaded by the browser (/api/_auth/session, never cached): the HTML of a page holds
  // no account data, so the service worker can keep it for offline use (#35, PRE-19).
  auth: { loadStrategy: 'client-only' },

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
      // Offline planning after a first visit (#35, PRE-19). The predicates live in @sc/shared/offline.ts
      // (tested): only public data and pages, never /api/me, /api/views, /api/_auth, /auth/ or /ics/.
      runtimeCaching: [
        {
          urlPattern: offlineDataRoute,
          handler: 'NetworkFirst',
          options: {
            cacheName: 'api-read',
            networkTimeoutSeconds: 4,
            cacheableResponse: { statuses: [200] },
            expiration: { maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 * 7 },
            plugins: [markServedFromCache],
          },
        },
        {
          urlPattern: offlinePageRoute,
          handler: 'NetworkFirst',
          options: {
            cacheName: 'pages',
            networkTimeoutSeconds: 3,
            cacheableResponse: { statuses: [200] },
            matchOptions: { ignoreSearch: true },
            expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 7 },
          },
        },
      ],
    },
    client: { installPrompt: true },
    devOptions: { enabled: false },
  },

  typescript: { strict: true },
});
