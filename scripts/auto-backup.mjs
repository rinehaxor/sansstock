#!/usr/bin/env node

/**
 * Auto Database Backup Script
 *
 * Features:
 * - Backup PostgreSQL database → compress → upload ke Cloudflare R2
 * - Auto delete backup lama di R2 (retention policy)
 * - Notifikasi Telegram saat sukses/gagal
 * - Log file untuk monitoring
 *
 * Usage:
 *   node scripts/auto-backup.mjs
 *
 * Cron (setiap hari jam 2 pagi):
 *   0 2 * * * cd /var/www/sansstocks && node scripts/auto-backup.mjs >> /var/log/db-backup.log 2>&1
 *
 * Cron (setiap hari jam 2 pagi, mingguan - Minggu):
 *   0 2 * * 0 cd /var/www/sansstocks && node scripts/auto-backup.mjs >> /var/log/db-backup.log 2>&1
 */

import { exec } from 'child_process';
import { promisify } from 'util';
import { S3Client, PutObjectCommand, ListObjectsV2Command, DeleteObjectsCommand } from '@aws-sdk/client-s3';
import fs from 'fs';
import { createGzip } from 'zlib';
import { pipeline } from 'stream/promises';
import https from 'https';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
import os from 'os';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables
dotenv.config({ path: resolve(__dirname, '../.env') });

const execAsync = promisify(exec);

// ============================================================
// CONFIGURATION
// ============================================================
const CONFIG = {
   // Backup settings
   appName: 'emitenhub',
   retention: {
      r2Days: parseInt(process.env.BACKUP_RETENTION_DAYS || '30'), // Simpan 30 hari di R2
   },

   // R2 Settings
   r2: {
      accountId: process.env.R2_ACCOUNT_ID,
      accessKeyId: process.env.R2_ACCESS_KEY_ID,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
      bucket: process.env.R2_BACKUP_BUCKET || process.env.R2_BUCKET_NAME,
      prefix: 'database-backups/', // Folder di dalam bucket
   },

   // Telegram Notification (opsional)
   telegram: {
      botToken: process.env.BACKUP_TELEGRAM_BOT_TOKEN,
      chatId: process.env.BACKUP_TELEGRAM_CHAT_ID,
   },
};

// ============================================================
// HELPER FUNCTIONS
// ============================================================

function log(message) {
   const timestamp = new Date().toISOString();
   console.log(`[${timestamp}] ${message}`);
}

function formatBytes(bytes) {
   if (bytes < 1024) return `${bytes} B`;
   if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
   return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function formatDuration(ms) {
   if (ms < 1000) return `${ms}ms`;
   return `${(ms / 1000).toFixed(1)}s`;
}

// Send Telegram notification
async function sendTelegramNotification(message) {
   const { botToken, chatId } = CONFIG.telegram;

   if (!botToken || !chatId) {
      log('ℹ️  Telegram notification skipped (BACKUP_TELEGRAM_BOT_TOKEN or BACKUP_TELEGRAM_CHAT_ID not set)');
      return;
   }

   return new Promise((resolve, reject) => {
      const body = JSON.stringify({
         chat_id: chatId,
         text: message,
         parse_mode: 'HTML',
      });

      const req = https.request(
         {
            hostname: 'api.telegram.org',
            path: `/bot${botToken}/sendMessage`,
            method: 'POST',
            headers: {
               'Content-Type': 'application/json',
               'Content-Length': Buffer.byteLength(body),
            },
         },
         (res) => {
            let data = '';
            res.on('data', (chunk) => (data += chunk));
            res.on('end', () => {
               if (res.statusCode === 200) {
                  log('📱 Telegram notification sent');
                  resolve();
               } else {
                  log(`⚠️  Telegram notification failed: ${data}`);
                  resolve(); // Don't fail backup because of notification failure
               }
            });
         },
      );

      req.on('error', (err) => {
         log(`⚠️  Telegram notification error: ${err.message}`);
         resolve(); // Don't fail backup because of notification failure
      });

      req.write(body);
      req.end();
   });
}

// Initialize R2 client
function createR2Client() {
   const { accountId, accessKeyId, secretAccessKey } = CONFIG.r2;

   if (!accountId || !accessKeyId || !secretAccessKey) {
      throw new Error('R2 credentials tidak ditemukan. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY di .env');
   }

   return new S3Client({
      region: 'auto',
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: {
         accessKeyId,
         secretAccessKey,
      },
   });
}

// ============================================================
// PG_DUMP AUTO-DETECT (Windows & Linux)
// ============================================================

async function findPgDump() {
   // 1. Cek PATH biasa dulu
   try {
      await execAsync('pg_dump --version');
      return 'pg_dump';
   } catch {}

   // 2. Coba lokasi default PostgreSQL di Windows
   const isWindows = os.platform() === 'win32';
   if (isWindows) {
      const pgRoot = 'C:\\Program Files\\PostgreSQL';
      if (fs.existsSync(pgRoot)) {
         const versions = fs.readdirSync(pgRoot).sort().reverse(); // Pakai versi terbaru
         for (const ver of versions) {
            const path = `${pgRoot}\\${ver}\\bin\\pg_dump.exe`;
            if (fs.existsSync(path)) {
               log(`✅ pg_dump ditemukan: ${path}`);
               return `"${path}"`;
            }
         }
      }
   }

   return null; // pg_dump tidak ditemukan
}

// Fallback: Backup menggunakan pure Node.js (tanpa pg_dump)
// Untuk database tidak terlalu besar (~ratusan MB)
async function createNodeJsBackup(databaseUrl, outputPath) {
   log('📦 Membuat dump dengan Node.js (pg) — fallback mode...');

   // Dynamic import postgres module
   const { default: postgres } = await import('postgres');
   const sql = postgres(databaseUrl, { max: 1 });

   try {
      // Export semua tabel sebagai SQL INSERT statements + schema
      const tables = await sql`
         SELECT tablename FROM pg_tables
         WHERE schemaname = 'public'
         ORDER BY tablename
      `;

      let sqlContent = '';
      sqlContent += `-- Auto Backup - ${CONFIG.appName}\n`;
      sqlContent += `-- Generated: ${new Date().toISOString()}\n`;
      sqlContent += `-- Method: Node.js (pg) fallback\n\n`;
      sqlContent += `SET client_encoding = 'UTF8';\n`;
      sqlContent += `SET standard_conforming_strings = on;\n\n`;

      for (const { tablename } of tables) {
         log(`  → Exporting table: ${tablename}`);
         sqlContent += `-- TABLE: ${tablename}\n`;

         // Get column info for proper ordering
         const columns = await sql`
            SELECT column_name, data_type
            FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = ${tablename}
            ORDER BY ordinal_position
         `;

         if (columns.length === 0) continue;
         const colNames = columns.map((c) => c.column_name);

         // Get all rows
         const rows = await sql`SELECT * FROM ${sql(tablename)}`;

         if (rows.length === 0) {
            sqlContent += `-- (no rows)\n\n`;
            continue;
         }

         sqlContent += `DELETE FROM "${tablename}";\n`;
         for (const row of rows) {
            const values = colNames.map((col) => {
               const val = row[col];
               if (val === null || val === undefined) return 'NULL';
               if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
               if (typeof val === 'number') return val;
               if (val instanceof Date) return `'${val.toISOString()}'`;
               if (typeof val === 'object') return `'${JSON.stringify(val).replace(/'/g, "''")}'`;
               return `'${String(val).replace(/'/g, "''")}'`;
            });

            sqlContent += `INSERT INTO "${tablename}" (${colNames.map((c) => `"${c}"`).join(', ')}) VALUES (${values.join(', ')});\n`;
         }
         sqlContent += '\n';
      }

      fs.writeFileSync(outputPath, sqlContent, 'utf8');
      await sql.end();

      const stats = fs.statSync(outputPath);
      log(`✅ Dump selesai: ${formatBytes(stats.size)} (${tables.length} tabel)`);
      return stats.size;
   } catch (err) {
      await sql.end();
      throw err;
   }
}

// ============================================================
// BACKUP FUNCTIONS
// ============================================================

async function createDatabaseDump(databaseUrl, outputPath) {
   log('📦 Membuat database dump...');

   // Coba pg_dump dulu (lebih lengkap, handling sequences, indexes, dll)
   const pgDumpPath = await findPgDump();

   if (pgDumpPath) {
      try {
         await execAsync(`${pgDumpPath} "${databaseUrl}" > "${outputPath}"`);

         if (!fs.existsSync(outputPath)) {
            throw new Error('Dump file tidak terbuat');
         }

         const stats = fs.statSync(outputPath);
         log(`✅ Dump selesai via pg_dump: ${formatBytes(stats.size)}`);
         return stats.size;
      } catch (err) {
         log(`⚠️  pg_dump gagal: ${err.message}`);
         log('🔄 Beralih ke Node.js fallback mode...');
      }
   } else {
      log('⚠️  pg_dump tidak ditemukan, menggunakan Node.js fallback...');
   }

   // Fallback: Pure Node.js backup
   return createNodeJsBackup(databaseUrl, outputPath);
}

async function compressDump(inputPath, outputPath) {
   log('🗜️  Mengkompress backup...');

   const gzip = createGzip({ level: 9 });
   const source = fs.createReadStream(inputPath);
   const destination = fs.createWriteStream(outputPath);
   await pipeline(source, gzip, destination);

   const inputSize = fs.statSync(inputPath).size;
   const outputSize = fs.statSync(outputPath).size;
   const ratio = ((1 - outputSize / inputSize) * 100).toFixed(1);

   log(`✅ Kompresi selesai: ${formatBytes(inputSize)} → ${formatBytes(outputSize)} (hemat ${ratio}%)`);
   return outputSize;
}

async function uploadToR2(r2Client, localPath, remoteKey) {
   log(`☁️  Mengupload ke R2: ${remoteKey}...`);

   const fileBuffer = fs.readFileSync(localPath);
   const { bucket } = CONFIG.r2;

   await r2Client.send(
      new PutObjectCommand({
         Bucket: bucket,
         Key: remoteKey,
         Body: fileBuffer,
         ContentType: 'application/gzip',
         Metadata: {
            'backup-date': new Date().toISOString(),
            database: CONFIG.appName,
            hostname: os.hostname(),
         },
      }),
   );

   log(`✅ Upload sukses: ${bucket}/${remoteKey}`);
}

// Delete old backups based on retention policy
async function cleanupOldBackups(r2Client) {
   const { bucket, prefix } = CONFIG.r2;
   const { r2Days } = CONFIG.retention;

   log(`🧹 Mengecek backup lama (lebih dari ${r2Days} hari)...`);

   // List all backups
   const listResponse = await r2Client.send(
      new ListObjectsV2Command({
         Bucket: bucket,
         Prefix: prefix,
      }),
   );

   if (!listResponse.Contents || listResponse.Contents.length === 0) {
      log('ℹ️  Tidak ada backup lama di R2');
      return 0;
   }

   const cutoffDate = new Date();
   cutoffDate.setDate(cutoffDate.getDate() - r2Days);

   const toDelete = listResponse.Contents.filter((obj) => {
      return obj.LastModified && obj.LastModified < cutoffDate;
   });

   if (toDelete.length === 0) {
      log(`ℹ️  Semua backup masih dalam periode retensi (${r2Days} hari)`);
      return 0;
   }

   log(`🗑️  Menghapus ${toDelete.length} backup lama...`);

   await r2Client.send(
      new DeleteObjectsCommand({
         Bucket: bucket,
         Delete: {
            Objects: toDelete.map((obj) => ({ Key: obj.Key })),
         },
      }),
   );

   for (const obj of toDelete) {
      log(`   Deleted: ${obj.Key}`);
   }

   log(`✅ ${toDelete.length} backup lama dihapus`);
   return toDelete.length;
}

// ============================================================
// MAIN BACKUP FUNCTION
// ============================================================

async function runBackup() {
   const startTime = Date.now();
   const timestamp = new Date().toISOString().replace(/[:.]/g, '-').substring(0, 19);
   const filename = `${CONFIG.appName}_backup_${timestamp}.sql.gz`;
   const tempDir = os.tmpdir();
   const tempSqlFile = resolve(tempDir, `db_backup_${timestamp}.sql`);
   const tempGzFile = resolve(tempDir, filename);
   const remoteKey = `${CONFIG.r2.prefix}${filename}`;

   log('═══════════════════════════════════════');
   log(`🚀 Auto Backup Database - ${CONFIG.appName}`);
   log('═══════════════════════════════════════');

   const databaseUrl = process.env.DATABASE_URL;
   if (!databaseUrl) {
      throw new Error('DATABASE_URL tidak ditemukan di environment variables');
   }

   let r2Client;
   try {
      r2Client = createR2Client();
   } catch (err) {
      throw new Error(`R2 client error: ${err.message}`);
   }

   try {
      // Step 1: Dump database
      await createDatabaseDump(databaseUrl, tempSqlFile);

      // Step 2: Compress
      const compressedSize = await compressDump(tempSqlFile, tempGzFile);

      // Step 3: Upload to R2
      await uploadToR2(r2Client, tempGzFile, remoteKey);

      // Step 4: Delete old backups
      const deletedCount = await cleanupOldBackups(r2Client);

      // Step 5: Cleanup temp files
      log('🧹 Membersihkan file sementara...');
      if (fs.existsSync(tempSqlFile)) fs.unlinkSync(tempSqlFile);
      if (fs.existsSync(tempGzFile)) fs.unlinkSync(tempGzFile);

      const duration = Date.now() - startTime;
      const successMsg = [
         `✅ <b>Backup Sukses - ${CONFIG.appName}</b>`,
         ``,
         `📅 Waktu: ${new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB`,
         `📁 File: <code>${filename}</code>`,
         `💾 Ukuran: ${formatBytes(compressedSize)}`,
         `🗑️ Backup lama dihapus: ${deletedCount}`,
         `⏱️ Durasi: ${formatDuration(duration)}`,
      ].join('\n');

      log('');
      log('═══════════════════════════════════════');
      log('✅ BACKUP BERHASIL!');
      log(`📁 File    : ${filename}`);
      log(`💾 Ukuran  : ${formatBytes(compressedSize)}`);
      log(`☁️  Lokasi  : ${CONFIG.r2.bucket}/${remoteKey}`);
      log(`🗑️  Dihapus : ${deletedCount} backup lama`);
      log(`⏱️  Durasi  : ${formatDuration(duration)}`);
      log('═══════════════════════════════════════');

      await sendTelegramNotification(successMsg);

      return { success: true, filename, size: compressedSize };
   } catch (error) {
      // Cleanup on failure
      if (fs.existsSync(tempSqlFile)) fs.unlinkSync(tempSqlFile);
      if (fs.existsSync(tempGzFile)) fs.unlinkSync(tempGzFile);
      throw error;
   }
}

// ============================================================
// RUN
// ============================================================

runBackup()
   .then(() => process.exit(0))
   .catch(async (error) => {
      log('');
      log('═══════════════════════════════════════');
      log(`❌ BACKUP GAGAL: ${error.message}`);
      log('═══════════════════════════════════════');

      // Kirim notifikasi Telegram saat gagal
      const errorMsg = [`❌ <b>Backup GAGAL - ${CONFIG.appName}</b>`, ``, `📅 Waktu: ${new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB`, `💥 Error: <code>${error.message}</code>`, ``, `⚠️ Segera cek server!`].join(
         '\n',
      );

      await sendTelegramNotification(errorMsg);
      process.exit(1);
   });
