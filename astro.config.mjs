import { defineConfig } from 'astro/config';
import tailwind from '@astrojs/tailwind';
import react from '@astrojs/react';
import node from '@astrojs/node';
import sitemap from '@astrojs/sitemap';
import sentry from '@sentry/astro';

const siteUrl = process.env.SITE_URL || 'https://emitenhub.com';

// https://astro.build/config
export default defineConfig({
   // Site URL diperlukan untuk sitemap dan SEO metadata
   site: siteUrl,
   output: 'server', // Server mode (hybrid tidak support dengan node adapter)
   adapter: node({
      mode: 'standalone',
   }),
   security: {
      checkOrigin: false,
   },
   integrations: [
      tailwind({
         // Optimize Tailwind CSS output
         applyBaseStyles: true,
      }),
      react(),
      sitemap(),
      sentry({
         project: 'javascript-astro',
         org: 'emitenhub',
         authToken: process.env.SENTRY_AUTH_TOKEN,
         // DSN is hardcoded, so always enabled
         dsn: process.env.SENTRY_DSN || 'https://33b43453ab45ec0766d6fdb32aa690c3@o4510429387685888.ingest.us.sentry.io/4510429388996608',
         enabled: true, // Always enabled since DSN is hardcoded
         tracesSampleRate: 1.0, // 100% of transactions for now (can reduce later)
         environment: process.env.NODE_ENV || 'development',
      }),
   ],
   image: {
      // Allow images from Supabase storage and other trusted sources
      domains: ['localhost', 'supabase.co', '*.supabase.co', 'aitfpijkletoyuxujmnc.supabase.co', 'images.unsplash.com'],
      remotePatterns: [
         {
            protocol: 'https',
            hostname: '**.supabase.co',
         },
         {
            protocol: 'https',
            hostname: 'aitfpijkletoyuxujmnc.supabase.co',
         },
         {
            protocol: 'https',
            hostname: 'images.unsplash.com',
         },
      ],
   },
   vite: {
      ssr: {
         noExternal: ['@radix-ui/react-slot', '@radix-ui/react-tabs'],
      },
      server: {
         // Increase max header size to prevent 431 errors
         // Default is usually 8KB, increase to 32KB
         maxRequestHeaderSize: 32 * 1024, // 32KB
      },
      build: {
         minify: false,
      },
   },
   ssr: {
      minify: false,
   },
});
