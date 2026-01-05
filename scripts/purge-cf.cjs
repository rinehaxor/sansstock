/**
 * Purge Cloudflare Cache - Simple Version
 *
 * Usage: node scripts/purge-cf.cjs YOUR_API_TOKEN YOUR_ZONE_ID
 *
 * Get your credentials from:
 * - API Token: https://dash.cloudflare.com/profile/api-tokens
 *   (Use "Edit zone DNS" template or create custom with "Cache Purge" permission)
 * - Zone ID: Dashboard > Your Domain > Overview (right sidebar)
 */

const CLOUDFLARE_API_TOKEN = process.argv[2] || process.env.CLOUDFLARE_API_TOKEN;
const CLOUDFLARE_ZONE_ID = process.argv[3] || process.env.CLOUDFLARE_ZONE_ID;

if (!CLOUDFLARE_API_TOKEN || !CLOUDFLARE_ZONE_ID) {
   console.error('❌ Missing Cloudflare credentials!');
   console.error('');
   console.error('Usage:');
   console.error('  node scripts/purge-cf.cjs YOUR_API_TOKEN YOUR_ZONE_ID');
   console.error('');
   console.error('Or set environment variables:');
   console.error('  CLOUDFLARE_API_TOKEN=your_token');
   console.error('  CLOUDFLARE_ZONE_ID=your_zone_id');
   console.error('');
   process.exit(1);
}

async function purgeCache() {
   try {
      console.log('🧹 Purging ALL Cloudflare cache...');
      console.log('⏳ Please wait...');
      console.log('');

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
         console.log('🎉 Done! Now try these steps:');
         console.log('');
         console.log('1. Open your dashboard:');
         console.log('   👉 https://emitenhub.com/dashboard/articles/new');
         console.log('');
         console.log('2. Hard refresh your browser:');
         console.log('   • Windows: Ctrl + Shift + R');
         console.log('   • Mac: Cmd + Shift + R');
         console.log('');
         console.log('3. If still 404, wait 30 seconds and try again');
         console.log('   (Cloudflare cache propagation)');
         console.log('');
      } else {
         console.error('❌ Failed to purge cache!');
         console.error('');
         console.error('Error details:', JSON.stringify(data.errors, null, 2));
         console.error('');
         console.error('Common issues:');
         console.error('  - Invalid API token (check permissions)');
         console.error('  - Wrong Zone ID (copy from Cloudflare dashboard)');
         console.error('  - API token needs "Cache Purge" permission');
         console.error('');
         process.exit(1);
      }
   } catch (error) {
      console.error('❌ Network Error:', error.message);
      console.error('');
      console.error('Please check:');
      console.error('  - Internet connection');
      console.error('  - Cloudflare API is accessible');
      console.error('');
      process.exit(1);
   }
}

purgeCache();
