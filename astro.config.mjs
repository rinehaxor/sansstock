import { defineConfig } from 'astro/config';
import tailwind from '@astrojs/tailwind';
import react from '@astrojs/react';
import node from '@astrojs/node';
import sitemap from '@astrojs/sitemap';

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
         // Minify JavaScript dan CSS menggunakan esbuild (default, faster)
         minify: 'esbuild',
         // Optimize chunk splitting untuk mengurangi unused JS
         rollupOptions: {
            output: {
               manualChunks: (id) => {
                  // Split vendor chunks
                  if (id.includes('node_modules')) {
                     if (id.includes('react') || id.includes('react-dom')) {
                        return 'react-vendor';
                     }
                     if (id.includes('@radix-ui')) {
                        return 'radix-vendor';
                     }
                     return 'vendor';
                  }
               },
            },
         },
      },
   },
});
