#!/usr/bin/env bash
# Routine deploy: pull latest code, rebuild, restart the PM2 process, then purge Cloudflare's
# edge cache. Without the last step, a fresh SEO fix (head tags, redirects, etc.) stays
# invisible to real visitors AND crawlers for up to Cloudflare's cached TTL after the deploy --
# and if Googlebot happens to crawl in that window, it captures the stale version. This closes
# that gap permanently instead of requiring a manual "Purge Everything" click after every deploy.
#
# Usage (run from the project root on the VPS, where .env and ecosystem.config.cjs live):
#   bash deploy.sh

set -euo pipefail

cd "$(dirname "$0")"

echo "==> Pulling latest code..."
git pull origin main

echo "==> Installing dependencies..."
npm install

echo "==> Building..."
npm run build

echo "==> Restarting app (pm2: sansstocks)..."
pm2 restart sansstocks

echo "==> Purging Cloudflare cache..."
ENV_FILE=".env"
CF_ZONE_ID=""
CF_API_TOKEN=""
if [ -f "$ENV_FILE" ]; then
  CF_ZONE_ID=$(grep -E '^CLOUDFLARE_ZONE_ID=' "$ENV_FILE" | head -1 | cut -d '=' -f2- | tr -d '\r')
  CF_API_TOKEN=$(grep -E '^CLOUDFLARE_API_TOKEN=' "$ENV_FILE" | head -1 | cut -d '=' -f2- | tr -d '\r')
fi

if [ -z "$CF_ZONE_ID" ] || [ -z "$CF_API_TOKEN" ]; then
  echo "WARNING: CLOUDFLARE_ZONE_ID / CLOUDFLARE_API_TOKEN not found in $ENV_FILE -- skipping purge."
  echo "The deploy is live, but Cloudflare's edge may keep serving the old page/headers until its cached TTL expires."
else
  RESPONSE=$(curl -s -X POST "https://api.cloudflare.com/client/v4/zones/$CF_ZONE_ID/purge_cache" \
    -H "Authorization: Bearer $CF_API_TOKEN" \
    -H "Content-Type: application/json" \
    --data '{"purge_everything":true}')

  if echo "$RESPONSE" | grep -q '"success":true'; then
    echo "Cloudflare cache purged successfully."
  else
    echo "WARNING: Cloudflare purge may have failed. Response:"
    echo "$RESPONSE"
  fi
fi

echo "==> Done."
