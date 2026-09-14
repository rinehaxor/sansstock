import type { MiddlewareHandler } from 'astro';

/**
 * Middleware untuk set cache headers pada image endpoints
 */
export const onRequest: MiddlewareHandler = async (context, next) => {
   // Security: Redirect HTTP to HTTPS in production
   if (import.meta.env.PROD && context.url.protocol === 'http:') {
      return Response.redirect(context.url.toString().replace('http://', 'https://'), 301);
   }

   // Canonicalize trailing slashes: astro.config.mjs has no trailingSlash setting, and in
   // 'server' output mode that means both /foo and /foo/ serve 200 with no redirect between
   // them -- two indexable URLs for the same content. Enforce no-trailing-slash except for
   // the root path itself and API routes (some client code may fetch those with a slash).
   const { pathname } = context.url;
   if (pathname.length > 1 && pathname.endsWith('/') && !pathname.startsWith('/api/')) {
      const target = new URL(context.url.toString());
      target.pathname = pathname.slice(0, -1);
      return Response.redirect(target.toString(), 301);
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

      // HSTS intentionally NOT set here. Cloudflare's edge (SSL/TLS > Edge Certificates > HSTS)
      // already injects this header with its own settings (incl. "preload"), and having both the
      // origin and the edge set different values results in two conflicting HSTS headers on the
      // same response. Cloudflare edge is the single source of truth -- see item 20 in the audit.

      // Referrer policy
      response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');

      // Content Security Policy - Comprehensive whitelist for all services
      response.headers.set(
         'Content-Security-Policy',
         "default-src 'self'; " +
            // Scripts: TipTap, Google (Ads, Analytics, Tag Manager, Fonts), TradingView, Cloudflare
            "script-src 'self' 'unsafe-inline' 'unsafe-eval' " +
            'https://www.googletagmanager.com https://www.google-analytics.com https://ssl.google-analytics.com ' +
            'https://pagead2.googlesyndication.com https://adservice.google.com https://googleads.g.doubleclick.net ' +
            'https://www.google.com https://www.gstatic.com https://fundingchoicesmessages.google.com ' +
            'https://ep1.adtrafficquality.google https://ep2.adtrafficquality.google ' +
            'https://challenges.cloudflare.com https://static.cloudflareinsights.com ' +
            'https://s3.tradingview.com https://www.tradingview.com ' +
            'https://connect.facebook.net; ' +
            // Styles: Google Fonts, inline styles for TipTap
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://www.gstatic.com; " +
            // Fonts: Google Fonts
            "font-src 'self' data: https://fonts.gstatic.com https://www.gstatic.com; " +
            // Images: Allow all HTTPS images for flexibility (articles, ads, embeds)
            "img-src 'self' data: https: blob: http:; " +
            // Connections: Google Analytics, Ads, Cloudflare, Supabase
            "connect-src 'self' " +
            'https://www.google-analytics.com https://ssl.google-analytics.com https://www.googletagmanager.com ' +
            'https://pagead2.googlesyndication.com https://adservice.google.com https://googleads.g.doubleclick.net ' +
            'https://ep1.adtrafficquality.google https://ep2.adtrafficquality.google ' +
            'https://fundingchoicesmessages.google.com ' +
            'https://challenges.cloudflare.com https://static.cloudflareinsights.com ' +
            'https://aitfpijkletoyuxujmnc.supabase.co https://supabase.co ' +
            'https://www.tradingview.com ' +
            'https://generativelanguage.googleapis.com; ' +
            // Frames: Ads, TradingView, Cloudflare Turnstile, Social Media
            "frame-src 'self' " +
            'https://www.googletagmanager.com https://pagead2.googlesyndication.com https://tpc.googlesyndication.com https://googleads.g.doubleclick.net ' +
            'https://ep1.adtrafficquality.google https://ep2.adtrafficquality.google ' +
            'https://www.google.com ' +
            'https://challenges.cloudflare.com ' +
            'https://www.tradingview.com https://s3.tradingview.com https://www.tradingview-widget.com https://s.tradingview.com ' +
            'https://www.facebook.com https://twitter.com https://platform.twitter.com; ' +
            // Media: Allow videos from trusted sources
            "media-src 'self' data: blob: https:; " +
            // Object/Embed: Block for security
            "object-src 'none'; " +
            // Base URI: Only same origin
            "base-uri 'self';",
      );
   }

   return response;
};
