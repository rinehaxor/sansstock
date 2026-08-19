import { defineConfig } from 'astro/config';
import tailwind from '@astrojs/tailwind';
import react from '@astrojs/react';
import node from '@astrojs/node';
import cloudflare from '@astrojs/cloudflare';

const siteUrl = process.env.SITE_URL || 'https://emitenhub.com';

// Auto-detect environment: Cloudflare Pages vs VPS/Local
// Cloudflare Pages sets CF_PAGES=1 automatically
const isCloudflarePages = process.env.CF_PAGES === '1';
const adapter = isCloudflarePages ? cloudflare() : node({ mode: 'standalone' });

// https://astro.build/config
export default defineConfig({
   // Site URL diperlukan untuk sitemap dan SEO metadata
   site: siteUrl,
   output: 'server',
   adapter: adapter, // Auto-switch based on environment
   security: {
      checkOrigin: false,
   },
   // Enable smart prefetching untuk faster navigation
   prefetch: {
      prefetchAll: true,
      defaultStrategy: 'hover', // Prefetch saat hover, optimal balance
   },
   integrations: [
      tailwind({
         // Optimize Tailwind CSS output
         applyBaseStyles: true,
      }),
      react(),
      // NOTE: @astrojs/sitemap intentionally removed. It auto-crawls every static route
      // (including robots.txt-disallowed /dashboard/* and /portal/* pages) into a competing
      // sitemap-index.xml/sitemap-0.xml pair that conflicts with the custom, DB-driven
      // src/pages/sitemap.xml.ts + sitemap-index.xml.ts, which is the single authoritative sitemap.
   ],
   image: {
      // Allow images from Supabase storage, R2, and other trusted sources
      domains: ['localhost', 'supabase.co', '*.supabase.co', 'aitfpijkletoyuxujmnc.supabase.co', 'images.unsplash.com', '*.r2.dev'],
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
         {
            protocol: 'https',
            hostname: '**.r2.dev',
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
         minify: 'esbuild', // Enable minification untuk reduce JS size dan improve mobile performance
         cssMinify: true, // Minify CSS juga
      },
   },
   ssr: {
      minify: 'esbuild', // Enable SSR minification untuk reduce response size (improve TTFB)
   },
});
