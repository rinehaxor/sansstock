// Sentry server-side configuration
// This file is loaded on the server

import * as Sentry from '@sentry/astro';

Sentry.init({
   dsn: process.env.SENTRY_DSN || 'https://33b43453ab45ec0766d6fdb32aa690c3@o4510429387685888.ingest.us.sentry.io/4510429388996608',
   // Adds request headers and IP for users, for more info visit:
   // https://docs.sentry.io/platforms/javascript/guides/astro/configuration/options/#sendDefaultPii
   sendDefaultPii: true,
   
   // Performance monitoring
   tracesSampleRate: 1.0, // 100% of transactions (adjust based on traffic)
   
   // Filter out common noise
   ignoreErrors: [
      // Ignore specific errors if needed
   ],
   
   beforeSend(event, hint) {
      // Filter out errors in development
      if (process.env.NODE_ENV !== 'production') {
         console.log('Sentry Event (dev mode):', event);
         // Don't send in development
         return null;
      }
      
      return event;
   },
});

