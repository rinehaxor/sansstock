# ============================================
# REMOTE REDEPLOY FROM WINDOWS
# ============================================
# This script will:
# 1. Upload files to VPS
# 2. Run rebuild on VPS
# 3. Purge Cloudflare cache
# ============================================

param(
    [Parameter(Mandatory=$false)]
    [string]$VPS_HOST = "your-vps-ip-or-hostname",
    
    [Parameter(Mandatory=$false)]
    [string]$VPS_USER = "root",
    
    [Parameter(Mandatory=$false)]
    [string]$VPS_PATH = "/var/www/sansstock"
)

Write-Host "🚀 Remote Redeploy to VPS" -ForegroundColor Cyan
Write-Host ""

# ============================================
# STEP 1: Upload astro.config.mjs
# ============================================

Write-Host "📤 Uploading astro.config.mjs to VPS..." -ForegroundColor Yellow

scp astro.config.mjs "${VPS_USER}@${VPS_HOST}:${VPS_PATH}/"

if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Failed to upload file!" -ForegroundColor Red
    exit 1
}

Write-Host "✅ File uploaded" -ForegroundColor Green
Write-Host ""

# ============================================
# STEP 2: Run rebuild on VPS
# ============================================

Write-Host "🏗️  Running rebuild on VPS..." -ForegroundColor Yellow
Write-Host ""

$remoteScript = @"
cd $VPS_PATH
echo '🧹 Cleaning build...'
rm -rf dist/ .astro/
echo '🏗️  Building...'
npm run build
echo '🔄 Restarting PM2...'
pm2 restart emitenhub
pm2 save
echo '🧹 Clearing Nginx cache...'
sudo rm -rf /var/cache/nginx/emitenhub/*
sudo systemctl reload nginx
echo '✅ Done!'
"@

ssh "${VPS_USER}@${VPS_HOST}" $remoteScript

if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Remote build failed!" -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "✅ VPS rebuild complete" -ForegroundColor Green
Write-Host ""

# ============================================
# STEP 3: Purge Cloudflare cache
# ============================================

Write-Host "🧹 Purging Cloudflare cache..." -ForegroundColor Yellow

$env:CLOUDFLARE_API_TOKEN = (Select-String -Path .env -Pattern "CLOUDFLARE_API_TOKEN=(.+)" | ForEach-Object { $_.Matches.Groups[1].Value })
$env:CLOUDFLARE_ZONE_ID = (Select-String -Path .env -Pattern "CLOUDFLARE_ZONE_ID=(.+)" | ForEach-Object { $_.Matches.Groups[1].Value })

node scripts\purge-cf.cjs

Write-Host ""
Write-Host "════════════════════════════════════════" -ForegroundColor Green
Write-Host "✅ DEPLOYMENT COMPLETE!" -ForegroundColor Green
Write-Host "════════════════════════════════════════" -ForegroundColor Green
Write-Host ""
Write-Host "🎯 Next steps:" -ForegroundColor Cyan
Write-Host "   1. Open: https://emitenhub.com/dashboard/articles/new"
Write-Host "   2. Hard refresh: Ctrl + Shift + R"
Write-Host "   3. Wait 30 seconds if still issues"
Write-Host ""
