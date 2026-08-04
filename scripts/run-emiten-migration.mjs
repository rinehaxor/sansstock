// Script to run the emiten table migration + import semua emiten IDX dari CSV
// Usage: node scripts/run-emiten-migration.mjs
//
// Langkah:
//   1. Jalankan migrasi SQL (buat tabel jika belum ada)
//   2. Import semua emiten dari idx-emiten-lengkap.csv (962 emiten)
//   3. ON CONFLICT DO NOTHING — aman dijalankan berulang kali

import { readFileSync, existsSync } from 'fs';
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

console.log('🚀 EmitenHub - Migration + Full IDX Import');
console.log('============================================');

const sql = postgres(DATABASE_URL, { max: 3 });

try {
   // ── Step 1: Jalankan migrasi SQL ──
   const migrationPath = join(__dirname, '../src/db/migrations/001_create_emiten.sql');
   if (existsSync(migrationPath)) {
      const migrationSql = readFileSync(migrationPath, 'utf8');
      console.log('\n📦 Step 1: Running migration 001_create_emiten.sql...');
      await sql.unsafe(migrationSql);
      console.log('   ✅ Migration completed.');
   } else {
      // Fallback: buat tabel langsung jika file migrasi tidak ada
      console.log('\n📦 Step 1: Creating emiten table...');
      await sql`
         CREATE TABLE IF NOT EXISTS emiten (
            id SERIAL PRIMARY KEY,
            ticker VARCHAR(10) NOT NULL UNIQUE,
            tag_slug VARCHAR(255),
            is_active BOOLEAN DEFAULT true,
            sort_order INTEGER DEFAULT 0,
            created_at TIMESTAMPTZ DEFAULT NOW()
         )
      `;
      console.log('   ✅ Table created.');
   }

   // ── Step 2: Import semua emiten dari CSV ──
   const csvPath = join(__dirname, 'idx-emiten-lengkap.csv');
   if (!existsSync(csvPath)) {
      console.log('\n⚠️  File idx-emiten-lengkap.csv tidak ditemukan, skip import CSV.');
   } else {
      console.log('\n📂 Step 2: Importing all emiten from idx-emiten-lengkap.csv...');

      const csvContent = readFileSync(csvPath, 'utf8');
      const allTickers = csvContent
         .split('\n')
         .map((line) => line.trim().toUpperCase())
         .filter((line) => line && line.length >= 2 && line.length <= 10 && /^[A-Z0-9]+$/.test(line));

      // Deduplicate
      const uniqueTickers = [...new Set(allTickers)];
      console.log(`   📊 Total ticker unik dari CSV: ${uniqueTickers.length}`);

      // Cek yang sudah ada di DB
      const existing = await sql`SELECT ticker FROM emiten`;
      const existingSet = new Set(existing.map((r) => r.ticker));
      const newTickers = uniqueTickers.filter((t) => !existingSet.has(t));

      console.log(`   ✅ Sudah ada di DB: ${existingSet.size}`);
      console.log(`   ➕ Akan ditambah: ${newTickers.length} emiten baru`);

      if (newTickers.length > 0) {
         // Get max sort_order
         const maxOrderResult = await sql`SELECT COALESCE(MAX(sort_order), 0) as max_order FROM emiten`;
         let nextOrder = parseInt(maxOrderResult[0]?.max_order || '0') + 1;

         // Bulk insert in batches of 50
         const batchSize = 50;
         let inserted = 0;

         for (let i = 0; i < newTickers.length; i += batchSize) {
            const batch = newTickers.slice(i, i + batchSize);
            const rows = batch.map((ticker, idx) => ({
               ticker,
               tag_slug: ticker.toLowerCase(),
               is_active: true,
               sort_order: nextOrder + i + idx,
            }));

            await sql`
               INSERT INTO emiten ${sql(rows, 'ticker', 'tag_slug', 'is_active', 'sort_order')}
               ON CONFLICT (ticker) DO NOTHING
            `;
            inserted += batch.length;
            process.stdout.write(`\r   Inserting... ${inserted}/${newTickers.length}`);
         }
         console.log(`\n   ✅ ${newTickers.length} emiten baru berhasil ditambahkan!`);
      }
   }

   // ── Step 3: Verify ──
   console.log('\n📋 Step 3: Verifikasi...');
   const total = await sql`SELECT COUNT(*) as count, COUNT(*) FILTER (WHERE is_active) as active FROM emiten`;
   console.log(`   Total emiten di DB: ${total[0].count} (aktif: ${total[0].active})`);

   const sample = await sql`SELECT ticker FROM emiten ORDER BY sort_order LIMIT 5`;
   console.log(`   Sample: ${sample.map((r) => r.ticker).join(', ')} ...`);

   console.log('\n🎉 Selesai! Semua emiten IDX sudah ada di database.');
} catch (err) {
   console.error('\n❌ Error:', err.message);
   if (err.detail) console.error('   Detail:', err.detail);
} finally {
   await sql.end();
}
