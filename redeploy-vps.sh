#!/bin/bash

# ============================================
# COMPLETE VPS REDEPLOYMENT SCRIPT
# ============================================
# This script will:
# 1. Stop and remove all PM2 processes
# 2. Stop and disable all systemctl services
# 3. Clean up old files
# 4. Deploy fresh application
# 5. Configure Nginx with optimized caching
# ============================================

set -e  # Exit on error

echo "🚀 Starting Complete VPS Redeployment..."
echo ""

# ============================================
# STEP 1: Clean up PM2 processes
# ============================================

echo "🧹 Cleaning up PM2 processes..."
pm2 stop all 2>/dev/null || echo "No PM2 processes to stop"
pm2 delete all 2>/dev/null || echo "No PM2 processes to delete"
pm2 save --force 2>/dev/null || true
echo "✅ PM2 processes cleaned"
echo ""

# ============================================
# STEP 2: Clean up systemctl services
# ============================================

echo "🧹 Cleaning up systemctl services..."

# List of possible service names
SERVICES=("emitenhub" "astro" "sansstocks" "node-app")

for service in "${SERVICES[@]}"; do
    if systemctl list-units --full -all | grep -q "$service.service"; then
        echo "Stopping $service.service..."
        sudo systemctl stop "$service.service" 2>/dev/null || true
        sudo systemctl disable "$service.service" 2>/dev/null || true
        
        # Remove service file if exists
        if [ -f "/etc/systemd/system/$service.service" ]; then
            sudo rm "/etc/systemd/system/$service.service"
            echo "Removed $service.service"
        fi
    fi
done

# Reload systemd daemon
sudo systemctl daemon-reload
echo "✅ Systemctl services cleaned"
echo ""

# ============================================
# STEP 3: Set up application directory
# ============================================

echo "📁 Setting up application directory..."

APP_DIR="/var/www/emitenhub"
APP_USER=$(whoami)

# Create directory if not exists
sudo mkdir -p "$APP_DIR"
sudo chown -R "$APP_USER:$APP_USER" "$APP_DIR"

echo "✅ Directory ready: $APP_DIR"
echo ""

# ============================================
# STEP 4: Install/Update Node.js if needed
# ============================================

echo "🔍 Checking Node.js version..."
if command -v node &> /dev/null; then
    NODE_VERSION=$(node -v)
    echo "Node.js $NODE_VERSION is installed"
else
    echo "⚠️  Node.js not found. Please install Node.js 18+ first"
    exit 1
fi
echo ""

# ============================================
# STEP 5: Build application
# ============================================

echo "🏗️  Building application..."

# Navigate to project directory
cd "$APP_DIR"

# Check if package.json exists
if [ ! -f "package.json" ]; then
    echo ""
    echo "❌ ERROR: package.json not found!"
    echo ""
    echo "📋 Please upload your project files first:"
    echo "   From your local machine, run:"
    echo "   scp -r /path/to/sansstocks/* user@your-vps:/var/www/emitenhub/"
    echo ""
    echo "   Or use Git:"
    echo "   cd /var/www/emitenhub"
    echo "   git clone https://github.com/rinehaxor/sansstock.git ."
    echo "   # or if already cloned:"
    echo "   git pull origin main"
    echo ""
    exit 1
fi

# Install dependencies
echo "📦 Installing dependencies..."
npm install

# Build the application
echo "🔨 Building Astro application..."
npm run build

echo "✅ Application built successfully"
echo ""

# ============================================
# STEP 6: Configure PM2
# ============================================

echo "⚙️  Configuring PM2..."

# Create PM2 ecosystem config
cat > "$APP_DIR/ecosystem.config.cjs" <<'ECOEOF'
module.exports = {
  apps: [{
    name: 'emitenhub',
    script: 'node',
    args: './dist/server/entry.mjs',
    instances: 1,
    exec_mode: 'cluster',
    env: {
      NODE_ENV: 'production',
      HOST: '127.0.0.1',
      PORT: 4321
    },
    error_file: './logs/err.log',
    out_file: './logs/out.log',
    log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    merge_logs: true,
    autorestart: true,
    max_restarts: 10,
    min_uptime: '10s',
    max_memory_restart: '500M'
  }]
};
ECOEOF

# Create logs directory
mkdir -p "$APP_DIR/logs"

# Start application with PM2
echo "🚀 Starting application with PM2..."
cd "$APP_DIR"
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup | tail -n 1 | sudo bash || true

echo "✅ PM2 configured and started"
echo ""

# ============================================
# STEP 7: Configure Nginx
# ============================================

echo "🌐 Configuring Nginx..."

# Create optimized Nginx config
sudo tee /etc/nginx/sites-available/emitenhub.com > /dev/null <<'NGINXEOF'
# Proxy cache configuration
proxy_cache_path /var/cache/nginx/emitenhub levels=1:2 keys_zone=emitenhub_cache:10m max_size=1g inactive=60m use_temp_path=off;

server {
  listen 80;
  server_name emitenhub.com www.emitenhub.com;

  # Gzip compression
  gzip on;
  gzip_vary on;
  gzip_min_length 1024;
  gzip_proxied any;
  gzip_comp_level 6;
  gzip_types text/plain text/css text/xml text/javascript application/json application/javascript application/xml+rss application/rss+xml font/truetype font/opentype application/vnd.ms-fontobject image/svg+xml;

  # Security headers
  add_header X-Content-Type-Options "nosniff" always;
  add_header X-Frame-Options "SAMEORIGIN" always;
  add_header X-XSS-Protection "1; mode=block" always;

  # Static assets - Cache 1 year
  location ~* \.(jpg|jpeg|png|gif|ico|css|js|svg|webp|woff|woff2|ttf|eot)$ {
    expires 1y;
    add_header Cache-Control "public, max-age=31536000, immutable";
    add_header X-Cache-Status $upstream_cache_status;
    access_log off;
    
    proxy_pass http://127.0.0.1:4321;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }

  # Astro image optimization - Cache 1 year
  location ~* /_image {
    expires 1y;
    add_header Cache-Control "public, max-age=31536000, immutable";
    add_header X-Cache-Status $upstream_cache_status;
    access_log off;
    
    proxy_pass http://127.0.0.1:4321;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }

  # API routes - NO CACHE
  location /api/ {
    proxy_pass http://127.0.0.1:4321;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    
    add_header Cache-Control "no-store, no-cache, must-revalidate";
    expires 0;
  }

  # Dashboard - NO CACHE
  location /dashboard/ {
    proxy_pass http://127.0.0.1:4321;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    
    add_header Cache-Control "no-store, no-cache, must-revalidate";
    expires 0;
  }

  # Homepage - Cache 3 minutes
  location = / {
    proxy_pass http://127.0.0.1:4321;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    
    proxy_cache emitenhub_cache;
    proxy_cache_valid 200 3m;
    proxy_cache_valid 404 1m;
    proxy_cache_use_stale error timeout updating http_500 http_502 http_503 http_504;
    proxy_cache_background_update on;
    proxy_cache_lock on;
    
    add_header X-Cache-Status $upstream_cache_status;
    proxy_cache_bypass $cookie_session;
    proxy_no_cache $cookie_session;
  }

  # Artikel pages - Cache 30 minutes
  location ~* ^/artikel/ {
    proxy_pass http://127.0.0.1:4321;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    
    proxy_cache emitenhub_cache;
    proxy_cache_valid 200 30m;
    proxy_cache_valid 301 302 1h;
    proxy_cache_valid 404 1m;
    proxy_cache_use_stale error timeout updating http_500 http_502 http_503 http_504;
    proxy_cache_background_update on;
    proxy_cache_lock on;
    
    add_header X-Cache-Status $upstream_cache_status;
    proxy_cache_bypass $cookie_session;
    proxy_no_cache $cookie_session;
  }

  # Category pages - Cache 5 minutes
  location ~* ^/categories/ {
    proxy_pass http://127.0.0.1:4321;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    
    proxy_cache emitenhub_cache;
    proxy_cache_valid 200 5m;
    proxy_cache_valid 404 1m;
    proxy_cache_use_stale error timeout updating http_500 http_502 http_503 http_504;
    proxy_cache_background_update on;
    proxy_cache_lock on;
    
    add_header X-Cache-Status $upstream_cache_status;
    proxy_cache_bypass $cookie_session;
    proxy_no_cache $cookie_session;
  }

  # Tag pages - Cache 5 minutes
  location ~* ^/tags/ {
    proxy_pass http://127.0.0.1:4321;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    
    proxy_cache emitenhub_cache;
    proxy_cache_valid 200 5m;
    proxy_cache_valid 404 1m;
    proxy_cache_use_stale error timeout updating http_500 http_502 http_503 http_504;
    proxy_cache_background_update on;
    proxy_cache_lock on;
    
    add_header X-Cache-Status $upstream_cache_status;
    proxy_cache_bypass $cookie_session;
    proxy_no_cache $cookie_session;
  }

  # All other routes
  location / {
    proxy_pass http://127.0.0.1:4321;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
NGINXEOF

# Enable site
sudo ln -sf /etc/nginx/sites-available/emitenhub.com /etc/nginx/sites-enabled/

# Create cache directory
sudo mkdir -p /var/cache/nginx/emitenhub
sudo chown -R www-data:www-data /var/cache/nginx/emitenhub
sudo chmod -R 755 /var/cache/nginx/emitenhub

# Test and reload Nginx
echo "🧪 Testing Nginx configuration..."
sudo nginx -t

if [ $? -eq 0 ]; then
    echo "✅ Nginx config valid"
    sudo systemctl reload nginx
    echo "✅ Nginx reloaded"
else
    echo "❌ Nginx config test failed!"
    exit 1
fi
echo ""

# ============================================
# STEP 8: Setup SSL with Certbot (optional)
# ============================================

echo "🔒 SSL Certificate Setup"
echo "To enable HTTPS, run:"
echo "  sudo certbot --nginx -d emitenhub.com -d www.emitenhub.com"
echo ""

# ============================================
# STEP 9: Create cache warmer
# ============================================

echo "📝 Creating cache warmer script..."

cat > /home/$(whoami)/cache-warmer.sh <<'WARMER'
#!/bin/bash
# Cache warmer for popular pages

# Warm homepage
curl -s https://emitenhub.com > /dev/null 2>&1

# Warm top 20 latest articles
curl -s "https://emitenhub.com/api/articles?status=published&limit=20" 2>/dev/null | \
  jq -r '.data[]? | "/artikel/\(.id)/\(.slug)"' 2>/dev/null | \
  while read url; do
    curl -s "https://emitenhub.com$url" > /dev/null 2>&1
  done
WARMER

chmod +x /home/$(whoami)/cache-warmer.sh

# Setup cron job (run every 5 minutes)
(crontab -l 2>/dev/null | grep -v cache-warmer.sh; echo "*/5 * * * * /home/$(whoami)/cache-warmer.sh") | crontab -

echo "✅ Cache warmer configured"
echo ""

# ============================================
# FINAL STATUS
# ============================================

echo ""
echo "═══════════════════════════════════════════"
echo "✅ DEPLOYMENT COMPLETE!"
echo "═══════════════════════════════════════════"
echo ""
echo "📊 Application Status:"
pm2 status
echo ""
echo "🌐 Nginx Status:"
sudo systemctl status nginx --no-pager | head -n 5
echo ""
echo "📁 Application Directory: $APP_DIR"
echo ""
echo "🔧 Useful Commands:"
echo "  - View PM2 logs:    pm2 logs emitenhub"
echo "  - Restart app:      pm2 restart emitenhub"
echo "  - View Nginx logs:  sudo tail -f /var/log/nginx/error.log"
echo "  - Clear cache:      sudo rm -rf /var/cache/nginx/emitenhub/*"
echo ""
echo "🧪 Test your site:"
echo "  curl -I http://emitenhub.com"
echo ""
echo "📊 Cache Strategy:"
echo "  - Homepage: 3 minutes"
echo "  - Articles: 30 minutes"
echo "  - Categories/Tags: 5 minutes"
echo "  - Static assets: 1 year"
echo "  - Cache warmer: Every 5 minutes"
echo ""
