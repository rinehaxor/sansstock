#!/usr/bin/env node

/**
 * Database Backup Script (Node.js version)
 *
 * Automatically backup PostgreSQL database to Cloudflare R2
 *
 * Usage: node scripts/backup-database.mjs
 * Cron: 0 2 * * 0 cd /var/www/sansstocks && node scripts/backup-database.mjs >> /var/log/db-backup.log 2>&1  (Weekly - Sunday 2 AM)
 */

import { exec } from 'child_process';
import { promisify } from 'util';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import fs from 'fs';
import { createGzip } from 'zlib';
import { pipeline } from 'stream/promises';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables
dotenv.config({ path: resolve(__dirname, '../.env') });

const execAsync = promisify(exec);

// Initialize R2 client
const R2 = new S3Client({
   region: 'auto',
   endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
   credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
   },
});

async function backupDatabase() {
   const timestamp = new Date().toISOString().replace(/[:.]/g, '-').substring(0, 19);
   const filename = `sansstocks_backup_${timestamp}.sql.gz`;
   const tempSqlFile = `/tmp/db_backup_${timestamp}.sql`;
   const tempGzFile = `/tmp/${filename}`;

   console.log(`[${new Date().toISOString()}] Starting database backup...`);

   try {
      // 1. Create database dump
      console.log(`[${new Date().toISOString()}] Creating PostgreSQL dump...`);

      const databaseUrl = process.env.DATABASE_URL;
      if (!databaseUrl) {
         throw new Error('DATABASE_URL not found in environment variables');
      }

      await execAsync(`pg_dump "${databaseUrl}" > "${tempSqlFile}"`);

      const stats = fs.statSync(tempSqlFile);
      console.log(`[${new Date().toISOString()}] Dump created: ${(stats.size / 1024 / 1024).toFixed(2)} MB`);

      // 2. Compress the dump
      console.log(`[${new Date().toISOString()}] Compressing...`);
      const gzip = createGzip({ level: 9 }); // Maximum compression
      const source = fs.createReadStream(tempSqlFile);
      const destination = fs.createWriteStream(tempGzFile);
      await pipeline(source, gzip, destination);

      const compressedStats = fs.statSync(tempGzFile);
      const compressionRatio = ((1 - compressedStats.size / stats.size) * 100).toFixed(1);
      console.log(`[${new Date().toISOString()}] Compressed: ${(compressedStats.size / 1024 / 1024).toFixed(2)} MB (${compressionRatio}% reduction)`);

      // 3. Upload to R2
      console.log(`[${new Date().toISOString()}] Uploading to R2...`);
      const fileBuffer = fs.readFileSync(tempGzFile);

      const backupBucket = process.env.R2_BACKUP_BUCKET || process.env.R2_BUCKET_NAME;

      await R2.send(
         new PutObjectCommand({
            Bucket: backupBucket,
            Key: `database/${filename}`,
            Body: fileBuffer,
            ContentType: 'application/gzip',
            Metadata: {
               'backup-date': new Date().toISOString(),
               database: 'sansstocks',
            },
         }),
      );

      console.log(`[${new Date().toISOString()}] ✅ Successfully uploaded to R2: database/${filename}`);

      // 4. Cleanup temporary files
      console.log(`[${new Date().toISOString()}] Cleaning up temporary files...`);
      fs.unlinkSync(tempSqlFile);
      fs.unlinkSync(tempGzFile);

      console.log(`[${new Date().toISOString()}] ✅ Backup completed successfully!`);
      console.log(`[${new Date().toISOString()}] Backup location: r2://${backupBucket}/database/${filename}`);

      return {
         success: true,
         filename,
         size: compressedStats.size,
         bucket: backupBucket,
      };
   } catch (error) {
      console.error(`[${new Date().toISOString()}] ❌ Backup failed:`, error.message);

      // Cleanup on failure
      if (fs.existsSync(tempSqlFile)) fs.unlinkSync(tempSqlFile);
      if (fs.existsSync(tempGzFile)) fs.unlinkSync(tempGzFile);

      process.exit(1);
   }
}

// Run backup
backupDatabase();
