#!/bin/bash
#
# Database Backup Script
# Automatically backup PostgreSQL database to Cloudflare R2
#
# Usage: ./backup-database.sh
# Cron: 0 2 * * 0 /path/to/backup-database.sh >> /var/log/db-backup.log 2>&1  (Weekly - Sunday 2 AM)

set -e  # Exit on error

# Configuration
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
DATE_ONLY=$(date +%Y%m%d)
BACKUP_DIR="/tmp/db-backups"
BACKUP_FILE="sansstocks_backup_${TIMESTAMP}.sql.gz"
BACKUP_PATH="${BACKUP_DIR}/${BACKUP_FILE}"

# Load environment variables (for VPS deployment)
if [ -f /var/www/sansstocks/.env ]; then
    export $(cat /var/www/sansstocks/.env | grep -v '^#' | xargs)
fi

# Ensure backup directory exists
mkdir -p $BACKUP_DIR

echo "[$(date)] Starting database backup..."

# 1. Create PostgreSQL dump and compress
echo "[$(date)] Creating database dump..."
pg_dump "$DATABASE_URL" | gzip > "$BACKUP_PATH"

# Check if backup was created successfully
if [ ! -f "$BACKUP_PATH" ]; then
    echo "[$(date)] ERROR: Backup file was not created!"
    exit 1
fi

BACKUP_SIZE=$(du -h "$BACKUP_PATH" | cut -f1)
echo "[$(date)] Backup created: $BACKUP_FILE ($BACKUP_SIZE)"

# 2. Upload to Cloudflare R2 using rclone
echo "[$(date)] Uploading to R2..."
if command -v rclone &> /dev/null; then
    rclone copy "$BACKUP_PATH" "r2:${R2_BACKUP_BUCKET}/database/" --progress
    
    if [ $? -eq 0 ]; then
        echo "[$(date)] ✅ Successfully uploaded to R2: database/${BACKUP_FILE}"
    else
        echo "[$(date)] ❌ Failed to upload to R2"
        exit 1
    fi
else
    echo "[$(date)] WARNING: rclone not found. Backup saved locally only."
fi

# 3. Clean up old local backups (keep last 30 days)
echo "[$(date)] Cleaning up old local backups..."
find $BACKUP_DIR -name "sansstocks_backup_*.sql.gz" -mtime +30 -delete
echo "[$(date)] Old backups cleaned (kept last 30 days)"

# 4. Optional: Clean up old R2 backups (keep last 30 days)
# You can set lifecycle rules in R2 dashboard instead
# Or use: rclone delete --min-age 30d r2:${R2_BACKUP_BUCKET}/database/

echo "[$(date)] ✅ Backup completed successfully!"
echo "[$(date)] Local: $BACKUP_PATH"
echo "[$(date)] Remote: r2:${R2_BACKUP_BUCKET}/database/${BACKUP_FILE}"
