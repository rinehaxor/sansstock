#!/usr/bin/env node

/**
 * Check if media_metadata table exists in local database
 */

import postgres from 'postgres';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load .env from parent directory
dotenv.config({ path: resolve(__dirname, '../.env') });

const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://postgres:password@localhost:5432/emitenhub';

console.log('🔍 Checking media_metadata table...\n');
console.log(`Database: ${DATABASE_URL.replace(/:[^:@]+@/, ':****@')}\n`);

const sql = postgres(DATABASE_URL);

try {
   // Check if table exists
   const tableExists = await sql`
      SELECT EXISTS (
         SELECT FROM information_schema.tables 
         WHERE table_schema = 'public' 
         AND table_name = 'media_metadata'
      ) as exists
   `;

   if (tableExists[0].exists) {
      console.log('✅ Table media_metadata EXISTS in local database\n');

      // Get table structure
      const columns = await sql`
         SELECT column_name, data_type, is_nullable, column_default
         FROM information_schema.columns
         WHERE table_name = 'media_metadata'
         ORDER BY ordinal_position
      `;

      console.log('📋 Table Structure:');
      console.table(columns);

      // Get row count
      const count = await sql`SELECT COUNT(*) as count FROM media_metadata`;
      console.log(`\n📊 Row count: ${count[0].count}`);
   } else {
      console.log('❌ Table media_metadata DOES NOT EXIST in local database');
      console.log('\n💡 This table needs to be created in BOTH local and production databases!');
   }
} catch (error) {
   console.error('❌ Error:', error.message);
} finally {
   await sql.end();
}
