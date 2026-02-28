#!/usr/bin/env node

/**
 * Database Restore Script
 *
 * Restore PostgreSQL database from R2 backup
 *
 * Usage:
 *   node scripts/restore-database.mjs [backup-filename]
 *   node scripts/restore-database.mjs sansstocks_backup_20260121_020000.sql.gz
 */

import { exec } from 'child_process';
import { promisify } from 'util';
import { S3Client, GetObjectCommand, ListObjectsV2Command } from '@aws-sdk/client-s3';
import fs from 'fs';
import { createGunzip } from 'zlib';
import { pipeline } from 'stream/promises';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
import readline from 'readline';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

dotenv.config({ path: resolve(__dirname, '../.env') });

const execAsync = promisify(exec);

const R2 = new S3Client({
   region: 'auto',
   endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
   credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
   },
});

const rl = readline.createInterface({
   input: process.stdin,
   output: process.stdout,
});

function question(query) {
   return new Promise((resolve) => rl.question(query, resolve));
}

async function listBackups() {
   const backupBucket = process.env.R2_BACKUP_BUCKET || process.env.R2_BUCKET_NAME;

   const response = await R2.send(
      new ListObjectsV2Command({
         Bucket: backupBucket,
         Prefix: 'database/',
      }),
   );

   const backups = (response.Contents || [])
      .filter((item) => item.Key?.endsWith('.sql.gz'))
      .sort((a, b) => (b.LastModified?.getTime() || 0) - (a.LastModified?.getTime() || 0))
      .slice(0, 10); // Show last 10 backups

   return backups;
}

async function restoreDatabase() {
   const backupFilename = process.argv[2];

   console.log('🔄 Database Restore Tool\n');

   try {
      // List available backups
      console.log('Fetching available backups from R2...\n');
      const backups = await listBackups();

      if (backups.length === 0) {
         console.log('❌ No backups found in R2');
         process.exit(1);
      }

      console.log('Available backups (latest 10):');
      backups.forEach((backup, index) => {
         const size = ((backup.Size || 0) / 1024 / 1024).toFixed(2);
         const date = backup.LastModified?.toISOString().substring(0, 19).replace('T', ' ');
         console.log(`  ${index + 1}. ${backup.Key} (${size} MB, ${date})`);
      });

      let selectedBackup;

      if (backupFilename) {
         // Use specified filename
         selectedBackup = backups.find((b) => b.Key?.includes(backupFilename));
         if (!selectedBackup) {
            console.log(`\n❌ Backup '${backupFilename}' not found`);
            process.exit(1);
         }
      } else {
         // Interactive selection
         const selection = await question('\nSelect backup number to restore (or press Enter for latest): ');
         const index = selection.trim() === '' ? 0 : parseInt(selection) - 1;

         if (index < 0 || index >= backups.length) {
            console.log('❌ Invalid selection');
            process.exit(1);
         }

         selectedBackup = backups[index];
      }

      console.log(`\n📦 Selected backup: ${selectedBackup.Key}`);

      // WARNING
      console.log('\n⚠️  WARNING: This will REPLACE the current database!');
      console.log('⚠️  All current data will be LOST!');
      const confirm = await question('\nType "RESTORE" to confirm: ');

      if (confirm.trim() !== 'RESTORE') {
         console.log('❌ Restore cancelled');
         process.exit(0);
      }

      // Download from R2
      console.log('\n📥 Downloading backup from R2...');
      const backupBucket = process.env.R2_BACKUP_BUCKET || process.env.R2_BUCKET_NAME;

      const response = await R2.send(
         new GetObjectCommand({
            Bucket: backupBucket,
            Key: selectedBackup.Key,
         }),
      );

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').substring(0, 19);
      const tempGzFile = `/tmp/restore_${timestamp}.sql.gz`;
      const tempSqlFile = `/tmp/restore_${timestamp}.sql`;

      // Save to temp file
      const writeStream = fs.createWriteStream(tempGzFile);
      await pipeline(response.Body, writeStream);

      console.log('✅ Download complete');

      // Decompress
      console.log('📦 Decompressing backup...');
      const gunzip = createGunzip();
      const source = fs.createReadStream(tempGzFile);
      const destination = fs.createWriteStream(tempSqlFile);
      await pipeline(source, gunzip, destination);

      console.log('✅ Decompression complete');

      // Restore to database
      console.log('🔄 Restoring to database...');
      const databaseUrl = process.env.DATABASE_URL;

      await execAsync(`psql "${databaseUrl}" < "${tempSqlFile}"`);

      console.log('✅ Database restored successfully!');

      // Cleanup
      console.log('🧹 Cleaning up temporary files...');
      fs.unlinkSync(tempGzFile);
      fs.unlinkSync(tempSqlFile);

      console.log('\n✅ Restore completed successfully!');
      rl.close();
   } catch (error) {
      console.error('\n❌ Restore failed:', error.message);
      rl.close();
      process.exit(1);
   }
}

restoreDatabase();
