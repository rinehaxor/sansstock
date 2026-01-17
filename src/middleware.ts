import type { MiddlewareHandler } from 'astro';

/**
 * Middleware untuk set cache headers pada image endpoints
 */
export const onRequest: MiddlewareHandler = async (context, next) => {
   // Security: Redirect HTTP to HTTPS in production
   if (import.meta.env.PROD && context.url.protocol === 'http:') {
      return Response.redirect(context.url.toString().replace('http://', 'https://'), 301);
   }

   const response = await next();

   // Set long cache headers untuk _image endpoint (Astro image optimization)
   if (context.url.pathname.startsWith('/_image')) {
      response.headers.set('Cache-Control', 'public, max-age=31536000, immutable'); // 1 year
      response.headers.set('Expires', new Date(Date.now() + 31536000 * 1000).toUTCString());
   }

   // Set cache headers untuk image proxy endpoint
   if (context.url.pathname.startsWith('/api/image-proxy/')) {
      response.headers.set('Cache-Control', 'public, max-age=31536000, immutable'); // 1 year
      response.headers.set('Expires', new Date(Date.now() + 31536000 * 1000).toUTCString());
   }

   // Set long cache headers untuk font files
   if (context.url.pathname.startsWith('/fonts/') && (context.url.pathname.endsWith('.woff2') || context.url.pathname.endsWith('.woff') || context.url.pathname.endsWith('.css'))) {
      response.headers.set('Cache-Control', 'public, max-age=31536000, immutable'); // 1 year
      response.headers.set('Expires', new Date(Date.now() + 31536000 * 1000).toUTCString());
      // Set proper content type untuk font files
      if (context.url.pathname.endsWith('.woff2')) {
         response.headers.set('Content-Type', 'font/woff2');
      } else if (context.url.pathname.endsWith('.woff')) {
         response.headers.set('Content-Type', 'font/woff');
      }
   }

   // Security: Add security headers in production
   if (import.meta.env.PROD) {
      // Prevent MIME type sniffing
      response.headers.set('X-Content-Type-Options', 'nosniff');

      // Allow same-origin iframes (for TradingView embeds, etc.)
      response.headers.set('X-Frame-Options', 'SAMEORIGIN');

      // XSS Protection (legacy, but still good to have)
      response.headers.set('X-XSS-Protection', '1; mode=block');

      // HSTS - Force HTTPS for 1 year
      response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');

      // Referrer policy
      response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');

      // Content Security Policy (permissive for TipTap editor, GA, Turnstile, TradingView)
      response.headers.set(
         'Content-Security-Policy',
         "default-src 'self'; " +
            "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com https://www.google-analytics.com https://challenges.cloudflare.com; " +
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
            "font-src 'self' https://fonts.gstatic.com; " +
            "img-src 'self' data: https: blob:; " +
            "connect-src 'self' https://www.google-analytics.com https://challenges.cloudflare.com; " +
            "frame-src 'self' https://challenges.cloudflare.com https://www.tradingview.com; " +
            "object-src 'none'; " +
            "base-uri 'self';",
      );
   }

   return response;
};
