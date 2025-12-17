#!/bin/bash

# Script untuk deploy Nginx configuration dengan HTML caching ke VPS
# Run this script on your VPS server

echo "🚀 Deploying Nginx Configuration with HTML Caching..."

# 1. Backup existing config
echo "📦 Backing up existing Nginx config..."
sudo cp /etc/nginx/sites-available/emitenhub /etc/nginx/sites-available/emitenhub.backup.$(date +%Y%m%d_%H%M%S)

# 2. Create cache directory
echo "📁 Creating cache directory..."
sudo mkdir -p /var/cache/nginx/emitenhub
sudo chown -R www-data:www-data /var/cache/nginx/emitenhub
sudo chmod -R 755 /var/cache/nginx/emitenhub

# 3. Copy new config
echo "📝 Copying new Nginx config..."
sudo cp nginx-emitenhub-optimized.conf /etc/nginx/sites-available/emitenhub

# 4. Test Nginx config
echo "🧪 Testing Nginx configuration..."
sudo nginx -t

if [ $? -eq 0 ]; then
    echo "✅ Nginx config test passed!"
    
    # 5. Reload Nginx
    echo "🔄 Reloading Nginx..."
    sudo systemctl reload nginx
    
    echo "✅ Nginx reloaded successfully!"
    echo ""
    echo "🎉 Deployment complete!"
    echo ""
    echo "📊 To verify caching is working:"
    echo "   1. Visit your website"
    echo "   2. Check response headers for 'X-Cache-Status'"
    echo "   3. First visit should show 'MISS'"
    echo "   4. Second visit should show 'HIT'"
    echo ""
    echo "🧹 To clear cache:"
    echo "   sudo rm -rf /var/cache/nginx/emitenhub/*"
    echo "   sudo systemctl reload nginx"
else
    echo "❌ Nginx config test failed!"
    echo "Please check the error messages above."
    echo "Restoring backup..."
    sudo cp /etc/nginx/sites-available/emitenhub.backup.$(date +%Y%m%d_%H%M%S) /etc/nginx/sites-available/emitenhub
    exit 1
fi
