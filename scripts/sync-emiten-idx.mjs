// Script: Auto-sync semua emiten dari IDX (Bursa Efek Indonesia)
// Sumber data: Yahoo Finance screener + IDX public API
// Usage: node scripts/sync-emiten-idx.mjs [--dry-run] [--limit=50]
//
// Mode:
//   --dry-run    : tampilkan apa yang akan diinsert, tanpa eksekusi ke DB
//   --limit=N    : batasi N ticker pertama (untuk testing)
//   --inactive   : set is_active=false untuk emiten baru (default: true)
//   --from-csv=file.csv : import dari CSV lokal (format: TICKER,TAG_SLUG atau cukup TICKER per baris)

import { readFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import postgres from 'postgres';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Parse CLI args
const args = process.argv.slice(2);
const isDryRun = args.includes('--dry-run');
const isInactive = args.includes('--inactive');
const limitArg = args.find((a) => a.startsWith('--limit='));
const csvArg = args.find((a) => a.startsWith('--from-csv='));
const limit = limitArg ? parseInt(limitArg.split('=')[1]) : null;
const csvFile = csvArg ? csvArg.split('=').slice(1).join('=') : null;

// Load DATABASE_URL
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
   console.error('❌ DATABASE_URL not found. Set it in .env or as environment variable.');
   process.exit(1);
}

// ─── Sumber 1: CSV lokal ──────────────────────────────────────────────────────
function loadFromCsv(filePath) {
   const resolved = existsSync(filePath) ? filePath : join(__dirname, filePath);
   if (!existsSync(resolved)) {
      console.error(`❌ File tidak ditemukan: ${filePath}`);
      process.exit(1);
   }
   const content = readFileSync(resolved, 'utf8');
   const lines = content
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'));

   const tickers = [];
   for (const line of lines) {
      // Support format: TICKER atau TICKER,TAG_SLUG
      const parts = line.split(',').map((p) => p.trim().toUpperCase());
      const ticker = parts[0].replace('.JK', '').replace(/[^A-Z0-9]/g, '');
      if (ticker.length >= 2 && ticker.length <= 10) {
         tickers.push(ticker);
      }
   }
   return tickers;
}

// ─── Sumber 2: IDX API (Bursa Efek Indonesia) ─────────────────────────────────
// IDX menyediakan data emiten via API publik mereka
async function fetchFromIDX() {
   console.log('📡 Fetching dari IDX API...');

   const tickers = [];
   let start = 0;
   const pageSize = 100;
   let hasMore = true;

   while (hasMore) {
      try {
         // IDX public API endpoint - listing semua saham
         const url = `https://www.idx.co.id/primary/StockData/GetSecuritiesStock?start=${start}&length=${pageSize}&code=&name=&sector=&board=`;

         const response = await fetch(url, {
            headers: {
               'User-Agent': 'Mozilla/5.0 (compatible; EmitenHub/1.0)',
               Accept: 'application/json',
               Referer: 'https://www.idx.co.id/',
            },
            signal: AbortSignal.timeout(15000),
         });

         if (!response.ok) {
            console.warn(`⚠️  IDX API gagal (status ${response.status}), coba sumber backup...`);
            return null;
         }

         const data = await response.json();
         const stocks = data?.data || data?.Data || [];

         if (!Array.isArray(stocks) || stocks.length === 0) {
            hasMore = false;
            break;
         }

         for (const stock of stocks) {
            const code = (stock.Code || stock.code || stock.ticker || '').toUpperCase().replace('.JK', '');
            if (code && code.length >= 2 && code.length <= 10) {
               tickers.push(code);
            }
         }

         console.log(`  Halaman ${Math.floor(start / pageSize) + 1}: ${stocks.length} emiten (total: ${tickers.length})`);

         start += pageSize;

         // Cek apakah ada halaman berikutnya
         const totalRecords = data?.recordsTotal || data?.RecordsTotal || 0;
         if (tickers.length >= totalRecords || stocks.length < pageSize) {
            hasMore = false;
         }

         // Rate limiting - jangan spam IDX
         await new Promise((r) => setTimeout(r, 500));
      } catch (err) {
         console.warn(`⚠️  Error fetching IDX halaman ${start}: ${err.message}`);
         hasMore = false;
      }
   }

   return tickers.length > 0 ? tickers : null;
}

// ─── Sumber 3: Yahoo Finance Screener (backup) ────────────────────────────────
async function fetchFromYahoo() {
   console.log('📡 Fetching dari Yahoo Finance screener (backup)...');

   const tickers = [];
   let offset = 0;
   const batchSize = 100;

   // Screener untuk semua saham Indonesia (exchange=JKT)
   const screenerBody = {
      offset: 0,
      size: batchSize,
      sortField: 'intradaymarketcap',
      sortType: 'DESC',
      quoteType: 'EQUITY',
      query: {
         operator: 'AND',
         operands: [{ operator: 'EQ', operands: ['exchange', 'JKT'] }],
      },
      userId: '',
      userIdType: 'guid',
   };

   let hasMore = true;
   while (hasMore) {
      try {
         screenerBody.offset = offset;
         const response = await fetch('https://query1.finance.yahoo.com/v1/finance/screener', {
            method: 'POST',
            headers: {
               'Content-Type': 'application/json',
               'User-Agent': 'Mozilla/5.0',
            },
            body: JSON.stringify(screenerBody),
            signal: AbortSignal.timeout(15000),
         });

         if (!response.ok) {
            console.warn(`⚠️  Yahoo screener gagal (status ${response.status})`);
            return null;
         }

         const data = await response.json();
         const quotes = data?.finance?.result?.[0]?.quotes || [];
         const total = data?.finance?.result?.[0]?.total || 0;

         if (quotes.length === 0) {
            hasMore = false;
            break;
         }

         for (const q of quotes) {
            const symbol = (q.symbol || '').replace('.JK', '').toUpperCase();
            if (symbol && symbol.length >= 2 && symbol.length <= 10) {
               tickers.push(symbol);
            }
         }

         console.log(`  Offset ${offset}: ${quotes.length} emiten (total: ${tickers.length}/${total})`);
         offset += batchSize;

         if (tickers.length >= total || quotes.length < batchSize) {
            hasMore = false;
         }

         await new Promise((r) => setTimeout(r, 300));
      } catch (err) {
         console.warn(`⚠️  Error Yahoo screener offset ${offset}: ${err.message}`);
         hasMore = false;
      }
   }

   return tickers.length > 0 ? tickers : null;
}

// ─── Sumber 4: Hardcoded list lengkap saham IDX (fallback) ───────────────────
// List ~100 saham terpopuler IDX sebagai fallback jika API tidak bisa diakses
function getHardcodedPopular() {
   console.log('📋 Menggunakan daftar emiten hardcoded (fallback)...');
   return [
      // LQ45 + IDX30 + saham populer
      'BBCA',
      'BBRI',
      'BMRI',
      'BBNI',
      'TLKM',
      'ASII',
      'GOTO',
      'BYAN',
      'ADRO',
      'ANTM',
      'AMMN',
      'CUAN',
      'PTBA',
      'UNVR',
      'INDF',
      'ICBP',
      'KLBF',
      'SMGR',
      'PGAS',
      'MEDC',
      'EXCL',
      'ISAT',
      'BSDE',
      'PWON',
      'MAPI',
      'AALI',
      'SIDO',
      'ACES',
      'MNCN',
      'EMTK',
      'HMSP',
      'GGRM',
      'BFIN',
      'ITMG',
      'BRPT',
      'MIKA',
      'TOWR',
      'HEAL',
      'ESSA',
      'HRUM',
      'DSNG',
      'PALM',
      'ASTRA',
      'JPFA',
      'TBIG',
      'SMRA',
      'INTP',
      'SCIA',
      'CLEO',
      'MDKA',
      'DNET',
      'HRTA',
      'BNGA',
      'AGII',
      'BNLI',
      'NISP',
      'MEGA',
      'BJTM',
      'BJBR',
      'BDMN',
      'PNLF',
      'MFIN',
      'BBTN',
      'BMAS',
      'NCKL',
      'MBMA',
      'DSSA',
      'GJTL',
      'LSIP',
      'SGRO',
      'TAPG',
      'SIMP',
      'BUMI',
      'KKGI',
      'MBSS',
      'TINS',
      'INCO',
      'VALE',
      'FREN',
      'LINK',
      'MTDL',
      'ARNA',
      'TOTO',
      'INAI',
      'KRAS',
      'MAIN',
      'RANC',
      'ACES',
      'RALS',
      'MYOR',
      'FOOD',
      'ULTJ',
      'DLTA',
      'MLBI',
      'CPIN',
      'CPRO',
      'FISH',
      'DSFI',
      'BOBA',
      'STTP',
      'EKAD',
      'ETWA',
      'FASW',
      'INKP',
      'TKIM',
      'SPMA',
      'KBLI',
      'KBLM',
      'VOKS',
      'SCCO',
      'ACST',
      'ADHI',
      'PTPP',
      'WIKA',
      'WSKT',
      'WTON',
      'NRCA',
      'TOTL',
      'SSIA',
      'BKSL',
      'DILD',
      'ELTY',
      'GPRA',
      'KIJA',
      'LPKR',
      'MKPI',
      'MTLA',
      'PLIN',
      'PPRO',
      'RODA',
   ];
}

// ─── Main ─────────────────────────────────────────────────────────────────────
async function main() {
   console.log('🚀 EmitenHub - Auto-sync Emiten IDX');
   console.log('=====================================');
   if (isDryRun) console.log('🔍 MODE: DRY RUN (tidak ada perubahan ke DB)');
   if (isInactive) console.log('ℹ️  Emiten baru akan di-set is_active=false');
   if (limit) console.log(`ℹ️  Limit: ${limit} ticker pertama`);
   console.log('');

   // ── Ambil daftar ticker ──
   let tickers = [];

   if (csvFile) {
      // Mode: dari CSV lokal
      console.log(`📂 Import dari CSV: ${csvFile}`);
      tickers = loadFromCsv(csvFile);
      console.log(`✅ ${tickers.length} ticker dari CSV`);
   } else {
      // Mode: auto-fetch dari internet
      // Coba IDX API dulu, fallback ke Yahoo, fallback ke hardcoded
      let fetched = await fetchFromIDX();
      if (!fetched) {
         fetched = await fetchFromYahoo();
      }
      if (!fetched) {
         fetched = getHardcodedPopular();
      }
      tickers = fetched;
   }

   // Remove duplicates & apply limit
   tickers = [...new Set(tickers)].sort();
   if (limit) tickers = tickers.slice(0, limit);

   console.log(`\n📊 Total ticker unik: ${tickers.length}`);

   if (isDryRun) {
      console.log('\n📋 Preview (10 pertama):');
      tickers.slice(0, 10).forEach((t, i) => console.log(`  ${i + 1}. ${t}`));
      if (tickers.length > 10) console.log(`  ... dan ${tickers.length - 10} lainnya`);
      console.log('\n✅ Dry run selesai. Jalankan tanpa --dry-run untuk eksekusi.');
      return;
   }

   // ── Koneksi DB ──
   const sql = postgres(DATABASE_URL, { max: 3 });

   try {
      // Pastikan tabel ada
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

      // Cek yang sudah ada
      const existing = await sql`SELECT ticker FROM emiten`;
      const existingSet = new Set(existing.map((r) => r.ticker));

      const newTickers = tickers.filter((t) => !existingSet.has(t));
      const alreadyExists = tickers.length - newTickers.length;

      console.log(`\n📋 Status:`);
      console.log(`  - Sudah ada di DB: ${alreadyExists} ticker`);
      console.log(`  - Akan ditambah:   ${newTickers.length} ticker baru`);

      if (newTickers.length === 0) {
         console.log('\n✅ Semua ticker sudah ada di DB, tidak ada yang perlu ditambah.');
         return;
      }

      // Bulk insert dengan batch 50 sekaligus
      const batchSize = 50;
      let inserted = 0;

      for (let i = 0; i < newTickers.length; i += batchSize) {
         const batch = newTickers.slice(i, i + batchSize);

         const rows = batch.map((ticker, idx) => ({
            ticker,
            tag_slug: ticker.toLowerCase(),
            is_active: !isInactive,
            sort_order: existingSet.size + i + idx + 1,
         }));

         await sql`
        INSERT INTO emiten ${sql(rows, 'ticker', 'tag_slug', 'is_active', 'sort_order')}
        ON CONFLICT (ticker) DO NOTHING
      `;

         inserted += batch.length;
         process.stdout.write(`\r  Inserting... ${inserted}/${newTickers.length}`);
      }

      console.log(`\n\n✅ Berhasil menambah ${newTickers.length} emiten baru ke DB!`);

      // Tampilkan summary
      const total = await sql`SELECT COUNT(*) as count, COUNT(*) FILTER (WHERE is_active) as active FROM emiten`;
      console.log(`\n📊 Total emiten di DB: ${total[0].count} (aktif: ${total[0].active})`);

      console.log('\n💡 Tips:');
      console.log('  - Emiten dengan is_active=false tidak tampil di listing');
      console.log('  - Edit sort_order di DB untuk atur urutan tampil');
      console.log('  - tag_slug = lowercase ticker, edit jika slug tag berbeda');
   } catch (err) {
      console.error('\n❌ Error:', err.message);
      if (err.detail) console.error('   Detail:', err.detail);
   } finally {
      await sql.end();
   }
}

main();
