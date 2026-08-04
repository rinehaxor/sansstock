// Script to run the emiten table migration
// Usage: node scripts/run-emiten-migration.mjs

import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import postgres from 'postgres';

const __dirname = dirname(fileURLToPath(import.meta.url));

let DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
   try {
      const envContent = readFileSync(join(__dirname, '../.env'), 'utf8');
      for (const line of envContent.split('\n')) {
         const trimmed = line.trim();
         if (trimmed.startsWith('DATABASE_URL=')) {
            DATABASE_URL = trimmed.slice('DATABASE_URL='.length).replace(/^["']|["']$/g, '');
            break;
         }
      }
   } catch {
      console.error('Could not read .env file');
   }
}

if (!DATABASE_URL) {
   console.error('DATABASE_URL not found. Set it in .env or as environment variable.');
   process.exit(1);
}

console.log('Connecting to database...');
const sql = postgres(DATABASE_URL, { max: 1 });

try {
   const migrationSql = readFileSync(join(__dirname, '../src/db/migrations/001_create_emiten.sql'), 'utf8');
   console.log('Running migration: 001_create_emiten.sql');

   await sql.unsafe(migrationSql);
   console.log('✅ Migration completed successfully!');

   // Verify table exists and show row count
   const count = await sql`SELECT COUNT(*) as count FROM emiten`;
   console.log(`\n📋 Table "emiten" has ${count[0].count} rows.`);

   const rows = await sql`SELECT ticker, tag_slug, sort_order FROM emiten ORDER BY sort_order LIMIT 10`;
   console.log('\nFirst 10 emiten:');
   rows.forEach((row) => {
      console.log(`  - ${row.ticker} (slug: ${row.tag_slug}, order: ${row.sort_order})`);
   });
} catch (err) {
   console.error('❌ Migration failed:', err.message);
} finally {
   await sql.end();
}
