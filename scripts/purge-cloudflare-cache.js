/**
 * Purge Cloudflare Cache for Dashboard
 *
 * Usage: node scripts/purge-cloudflare-cache.js
 *
 * This will clear cache for /dashboard/* to fix JS 404 errors
 */

import 'dotenv/config';

const CLOUDFLARE_API_TOKEN = process.env.CLOUDFLARE_API_TOKEN;
const CLOUDFLARE_ZONE_ID = process.env.CLOUDFLARE_ZONE_ID;

if (!CLOUDFLARE_API_TOKEN || !CLOUDFLARE_ZONE_ID) {
   console.error('❌ Missing Cloudflare credentials!');
   console.error('Please set in .env:');
   console.error('  CLOUDFLARE_API_TOKEN=your_token');
   console.error('  CLOUDFLARE_ZONE_ID=your_zone_id');
   process.exit(1);
}

async function purgeCache() {
   try {
      console.log('🧹 Purging Cloudflare cache for dashboard...');

      const response = await fetch(`https://api.cloudflare.com/client/v4/zones/${CLOUDFLARE_ZONE_ID}/purge_cache`, {
         method: 'POST',
         headers: {
            Authorization: `Bearer ${CLOUDFLARE_API_TOKEN}`,
            'Content-Type': 'application/json',
         },
         body: JSON.stringify({
            files: ['https://emitenhub.com/dashboard/*', 'https://emitenhub.com/_astro/*'],
         }),
      });

      const data = await response.json();

      if (data.success) {
         console.log('✅ Cloudflare cache purged successfully!');
         console.log('   - Purged: /dashboard/*');
         console.log('   - Purged: /_astro/*');
         console.log('');
         console.log('🎉 Done! Try accessing the dashboard now.');
      } else {
         console.error('❌ Failed to purge cache:', data.errors);
         process.exit(1);
      }
   } catch (error) {
      console.error('❌ Error:', error.message);
      process.exit(1);
   }
}

// Alternative: Purge everything (use with caution)
async function purgeEverything() {
   try {
      console.log('🧹 Purging ALL Cloudflare cache...');
      console.log('⚠️  This will clear cache for the entire site!');

      const response = await fetch(`https://api.cloudflare.com/client/v4/zones/${CLOUDFLARE_ZONE_ID}/purge_cache`, {
         method: 'POST',
         headers: {
            Authorization: `Bearer ${CLOUDFLARE_API_TOKEN}`,
            'Content-Type': 'application/json',
         },
         body: JSON.stringify({
            purge_everything: true,
         }),
      });

      const data = await response.json();

      if (data.success) {
         console.log('✅ All Cloudflare cache purged!');
      } else {
         console.error('❌ Failed to purge cache:', data.errors);
         process.exit(1);
      }
   } catch (error) {
      console.error('❌ Error:', error.message);
      process.exit(1);
   }
}

// Check command line arguments
const args = process.argv.slice(2);

if (args.includes('--all')) {
   console.log('⚠️  Purging EVERYTHING...');
   purgeEverything();
} else {
   purgeCache();
}
