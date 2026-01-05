/**
 * Purge Cloudflare Cache for Dashboard
 *
 * Usage: node scripts/purge-cloudflare-cache.cjs
 *
 * This will clear cache for /dashboard/* to fix JS 404 errors
 */

require('dotenv').config();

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
            purge_everything: true,
         }),
      });

      const data = await response.json();

      if (data.success) {
         console.log('✅ Cloudflare cache purged successfully!');
         console.log('');
         console.log('🎉 Done! Try accessing the dashboard now.');
         console.log('   👉 https://emitenhub.com/dashboard/articles/new');
         console.log('');
         console.log('⚠️  Hard refresh your browser:');
         console.log('   - Windows: Ctrl + Shift + R');
         console.log('   - Mac: Cmd + Shift + R');
      } else {
         console.error('❌ Failed to purge cache:', data.errors);
         process.exit(1);
      }
   } catch (error) {
      console.error('❌ Error:', error.message);
      process.exit(1);
   }
}

purgeCache();
