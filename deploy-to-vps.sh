#!/bin/bash

# VPS Nginx Deployment Script - Optimized Configuration
# Run this on your VPS to update Nginx config with caching

echo "🚀 Updating Nginx Configuration with Caching..."

# Create optimized Nginx config
cat > /tmp/emitenhub.com <<'EOF'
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

  # Astro image optimization endpoint - Cache 1 year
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

  # Homepage - Cache 5 minutes
  location = / {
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

  # Artikel pages - Cache 10 minutes
  location ~* ^/artikel/ {
    proxy_pass http://127.0.0.1:4321;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    
    proxy_cache emitenhub_cache;
    proxy_cache_valid 200 10m;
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
EOF

# Backup old config
echo "📦 Backing up old config..."
sudo cp /etc/nginx/sites-available/emitenhub.com /etc/nginx/sites-available/emitenhub.com.backup.$(date +%Y%m%d_%H%M%S)

# Copy new config
echo "📝 Installing new config..."
sudo cp /tmp/emitenhub.com /etc/nginx/sites-available/emitenhub.com

# Create cache directory
echo "📁 Creating cache directory..."
sudo mkdir -p /var/cache/nginx/emitenhub
sudo chown -R www-data:www-data /var/cache/nginx/emitenhub
sudo chmod -R 755 /var/cache/nginx/emitenhub

# Test config
echo "🧪 Testing Nginx config..."
sudo nginx -t

if [ $? -eq 0 ]; then
    echo "✅ Config test passed!"
    echo "🔄 Reloading Nginx..."
    sudo systemctl reload nginx
    echo ""
    echo "🎉 Deployment complete!"
    echo ""
    echo "📊 To verify:"
    echo "   curl -I https://emitenhub.com | grep X-Cache-Status"
    echo ""
    echo "   First request: X-Cache-Status: MISS"
    echo "   Second request: X-Cache-Status: HIT"
else
    echo "❌ Config test failed!"
    echo "Restoring backup..."
    sudo cp /etc/nginx/sites-available/emitenhub.com.backup.* /etc/nginx/sites-available/emitenhub.com
    exit 1
fi
