import { defineConfig } from 'astro/config';
import tailwind from '@astrojs/tailwind';
import react from '@astrojs/react';
import node from '@astrojs/node';
import cloudflare from '@astrojs/cloudflare';
import sitemap from '@astrojs/sitemap';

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
      sitemap(),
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
         noExternal: ['react', 'react-dom', '@radix-ui/react-slot', '@radix-ui/react-tabs', 'react-hot-toast', 'react-hook-form', '@hookform/resolvers'],
      },
      server: {
         // Increase max header size to prevent 431 errors
         // Default is usually 8KB, increase to 32KB
         maxRequestHeaderSize: 32 * 1024, // 32KB
      },
      build: {
         minify: 'esbuild', // Enable minification untuk reduce JS size dan improve mobile performance
         cssMinify: true, // Minify CSS juga
         rollupOptions: {
            output: {
               // Ensure React is properly bundled
               manualChunks: undefined,
            },
         },
      },
   },
   ssr: {
      minify: 'esbuild', // Enable SSR minification untuk reduce response size (improve TTFB)
   },
});
