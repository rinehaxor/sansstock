#!/bin/bash

# ============================================
# QUICK REDEPLOY - Fix Missing JS Files
# ============================================
# This script quickly rebuilds and redeploys
# to fix 404 errors on JS/CSS files
# ============================================

set -e  # Exit on error

echo "🚀 Starting Quick Redeploy..."
echo ""

APP_DIR="/var/www/sansstock"
cd "$APP_DIR"

# ============================================
# STEP 1: Pull latest code (if using git)
# ============================================

echo "📥 Pulling latest code..."
if [ -d ".git" ]; then
    git pull origin main || echo "⚠️  Not using git or no changes"
fi
echo ""

# ============================================
# STEP 2: Clean old build
# ============================================

echo "🧹 Cleaning old build..."
rm -rf dist/
rm -rf .astro/
echo "✅ Build cleaned"
echo ""

# ============================================
# STEP 3: Rebuild application
# ============================================

echo "🏗️  Rebuilding application..."
npm run build
echo "✅ Build complete"
echo ""

# ============================================
# STEP 4: Restart PM2
# ============================================

echo "🔄 Restarting PM2..."
pm2 restart emitenhub
pm2 save
echo "✅ PM2 restarted"
echo ""

# ============================================
# STEP 5: Clear Nginx cache
# ============================================

echo "🧹 Clearing Nginx cache..."
sudo rm -rf /var/cache/nginx/emitenhub/*
sudo systemctl reload nginx
echo "✅ Nginx cache cleared and reloaded"
echo ""

# ============================================
# STEP 6: Verify
# ============================================

echo "🧪 Verifying deployment..."
echo ""
echo "PM2 Status:"
pm2 status
echo ""
echo "Testing site..."
curl -I http://127.0.0.1:4321 2>&1 | head -n 1
echo ""

echo "✅ DEPLOYMENT COMPLETE!"
echo ""
echo "⚠️  IMPORTANT: Clear Cloudflare cache!"
echo "   Run this from your local machine:"
echo "   node scripts/purge-cloudflare-cache.js"
echo ""
echo "   Or manually in Cloudflare Dashboard:"
echo "   1. Go to Cloudflare Dashboard > Caching > Configuration"
echo "   2. Click 'Purge Everything' or 'Custom Purge'"
echo "   3. Purge: /dashboard/*"
echo ""
