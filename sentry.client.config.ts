// Sentry client-side configuration
// This file is loaded in the browser

import * as Sentry from '@sentry/astro';

Sentry.init({
   dsn: import.meta.env.PUBLIC_SENTRY_DSN || import.meta.env.SENTRY_DSN || 'https://33b43453ab45ec0766d6fdb32aa690c3@o4510429387685888.ingest.us.sentry.io/4510429388996608',
   // Adds request headers and IP for users, for more info visit:
   // https://docs.sentry.io/platforms/javascript/guides/astro/configuration/options/#sendDefaultPii
   sendDefaultPii: true,

   // Performance monitoring
   tracesSampleRate: 1.0, // 100% of transactions (adjust based on traffic)

   // Session replay (optional, uses quota)
   replaysSessionSampleRate: 0.1, // 10% of sessions
   replaysOnErrorSampleRate: 1.0, // 100% of sessions with errors

   // Filter out common noise
   ignoreErrors: [
      // Browser extensions
      'top.GLOBALS',
      'originalCreateNotification',
      'canvas.contentDocument',
      'MyApp_RemoveAllHighlights',
      'atomicFindClose',
      // Facebook borked
      'fb_xd_fragment',
      'bmi_SafeAddOnload',
      'EBCallBackMessageReceived',
      // Network errors that are not real errors
      'NetworkError',
      'Network request failed',
      // Ignore specific errors if needed
   ],

   beforeSend(event, hint) {
      // In development, log but still send (for testing)
      // Set SENTRY_DISABLE_DEV=true in .env to disable in dev
      if (import.meta.env.DEV && import.meta.env.SENTRY_DISABLE_DEV === 'true') {
         console.log('Sentry Event (dev mode - disabled):', event);
         return null;
      }

      if (import.meta.env.DEV) {
         console.log('Sentry Event (dev mode - sending):', event);
      }

      return event;
   },
});
