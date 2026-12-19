import { version } from './package.json'

export default defineNuxtConfig({

  modules: ['@pinia/nuxt', '@nuxt/eslint', '@nuxt/ui', '@nuxt/test-utils'],
  ssr: false,

  // components live in domain subdirectories (cards/, table/, setup/) but are
  // referenced unprefixed in templates (<PlayingCard>, <ChipStack>, ...)
  components: [{ path: '~/components', pathPrefix: false }],

  devtools: {
    enabled: true
  },

  app: {
    head: {
      htmlAttrs: { lang: 'en' },
      // inline so the first paint is dark even before any stylesheet arrives
      bodyAttrs: { style: 'background-color: #0a0a0a' },
      title: 'Blackjack Trainer',
      link: [
        { rel: 'icon', href: '/favicon.ico', sizes: '48x48' },
        { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' }
      ],
      meta: [
        { name: 'description', content: 'Authentic casino blackjack simulator and trainer — basic strategy, card counting, official-rulebook rules' },
        { property: 'og:title', content: 'Blackjack Trainer' },
        { property: 'og:description', content: 'Basic strategy coaching and Hi-Lo counting practice on rules from official casino documents.' },
        { property: 'og:image', content: 'https://blackjack.metaincognita.com/og-image.png' },
        { property: 'og:image:width', content: '1200' },
        { property: 'og:image:height', content: '630' },
        { property: 'og:image:alt', content: 'Blackjack Trainer — basic strategy and Hi-Lo counting on official casino rules' },
        { property: 'og:type', content: 'website' },
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: 'Blackjack Trainer' },
        { name: 'twitter:description', content: 'Basic strategy coaching and Hi-Lo counting practice on rules from official casino documents.' },
        { name: 'twitter:image', content: 'https://blackjack.metaincognita.com/og-image.png' },
        { name: 'twitter:image:alt', content: 'Blackjack Trainer — basic strategy and Hi-Lo counting on official casino rules' }
      ]
    }
  },

  css: ['~/assets/css/main.css'],

  colorMode: {
    preference: 'dark',
    fallback: 'dark'
  },

  // branded boot screen while the SPA bundle loads (app/spa-loading-template.html)
  spaLoadingTemplate: true,

  runtimeConfig: {
    public: {
      // single source of truth: package.json — the footer reads this at build time
      version
    }
  },

  compatibilityDate: '2025-01-15',

  eslint: {
    config: {
      stylistic: {
        commaDangle: 'never',
        braceStyle: '1tbs'
      }
    }
  },

  icon: {
    // no runtime icon provider — every icon ships in the client bundle (guidelines §1.3
    // local-only; the CSP has no iconify host). scan covers icons named in app source;
    // the explicit list covers @nuxt/ui internals the scan cannot see (measured via the
    // render smoke — each entry came from a captured api.iconify.design request).
    provider: 'none',
    clientBundle: {
      scan: true,
      icons: ['lucide:check', 'lucide:x']
    }
  }
})
