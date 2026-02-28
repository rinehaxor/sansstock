#!/bin/bash
# Database Backup Script - Local VPS Storage Only
# This script backs up PostgreSQL database to local VPS storage
#
# Cron setup (weekly on Sunday at 2 AM):
# 0 2 * * 0 /var/www/emitenhub/scripts/backup-database-local.sh >> /var/log/db-backup.log 2>&1

set -e

# Configuration
BACKUP_DIR="/var/backups/database"
TIMESTAMP=$(date +"%Y-%m-%d_%H-%M-%S")
BACKUP_FILE="sansstocks_backup_${TIMESTAMP}.sql.gz"
LOG_FILE="/var/log/db-backup.log"

# Load DATABASE_URL from .env (handle Windows line endings)
if [ -f "/var/www/emitenhub/.env" ]; then
    export DATABASE_URL=$(grep "^DATABASE_URL=" /var/www/emitenhub/.env | cut -d '=' -f 2- | tr -d '\r\n"' | tr -d "'")
fi

# Verify DATABASE_URL is loaded
if [ -z "$DATABASE_URL" ]; then
    echo "[$(date)] ❌ ERROR: DATABASE_URL not found in .env" | tee -a "$LOG_FILE"
    exit 1
fi

echo "[$(date)] ========================================" | tee -a "$LOG_FILE"
echo "[$(date)] Starting database backup..." | tee -a "$LOG_FILE"

# Create backup directory if not exists
mkdir -p "$BACKUP_DIR"

# Perform database backup
echo "[$(date)] Creating PostgreSQL dump..." | tee -a "$LOG_FILE"

# Extract connection details from DATABASE_URL
# Format: postgresql://user:password@host:port/database
DB_USER=$(echo $DATABASE_URL | sed -n 's#.*://\([^:]*\):.*#\1#p')
DB_PASS=$(echo $DATABASE_URL | sed -n 's#.*://[^:]*:\([^@]*\)@.*#\1#p')
DB_HOST=$(echo $DATABASE_URL | sed -n 's#.*@\([^:]*\):.*#\1#p')
DB_PORT=$(echo $DATABASE_URL | sed -n 's#.*:\([0-9]*\)/.*#\1#p')
DB_NAME=$(echo $DATABASE_URL | sed -n 's#.*/\([^?]*\).*#\1#p')

# Perform backup with compression
# Skip problematic schemas (auth, storage, extensions)
# Focus on public schema only
PGPASSWORD="$DB_PASS" pg_dump \
    -h "$DB_HOST" \
    -p "$DB_PORT" \
    -U "$DB_USER" \
    -d "$DB_NAME" \
    --no-owner \
    --no-acl \
    --schema=public \
    --if-exists \
    --clean \
    | gzip > "${BACKUP_DIR}/${BACKUP_FILE}"

if [ $? -eq 0 ]; then
    BACKUP_SIZE=$(du -h "${BACKUP_DIR}/${BACKUP_FILE}" | cut -f1)
    echo "[$(date)] ✅ Backup successful: ${BACKUP_FILE} (${BACKUP_SIZE})" | tee -a "$LOG_FILE"
else
    echo "[$(date)] ❌ Backup failed!" | tee -a "$LOG_FILE"
    exit 1
fi

# Cleanup old backups (keep last 30 days)
echo "[$(date)] Cleaning up old backups (keeping last 30 days)..." | tee -a "$LOG_FILE"
find "$BACKUP_DIR" -name "sansstocks_backup_*.sql.gz" -type f -mtime +30 -delete

# Show disk usage
TOTAL_SIZE=$(du -sh "$BACKUP_DIR" | cut -f1)
BACKUP_COUNT=$(ls -1 "$BACKUP_DIR" | wc -l)
echo "[$(date)] Total backups: ${BACKUP_COUNT} files (${TOTAL_SIZE})" | tee -a "$LOG_FILE"
echo "[$(date)] Backup completed successfully!" | tee -a "$LOG_FILE"
echo "[$(date)] Location: ${BACKUP_DIR}/${BACKUP_FILE}" | tee -a "$LOG_FILE"
echo "[$(date)] ========================================" | tee -a "$LOG_FILE"
