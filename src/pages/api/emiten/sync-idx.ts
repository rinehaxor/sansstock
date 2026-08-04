// API: POST /api/emiten/sync-idx
// Fetch semua emiten dari IDX API dan bulk insert ke DB
export const prerender = false;

import type { APIRoute } from 'astro';
import sql from '../../../lib/db';
import { validateAndRefreshSession } from '../../../lib/auth-session';

async function fetchAllFromIDX(): Promise<string[]> {
   const tickers: string[] = [];
   let start = 0;
   const pageSize = 100;
   let hasMore = true;

   while (hasMore) {
      try {
         const url = `https://www.idx.co.id/primary/StockData/GetSecuritiesStock?start=${start}&length=${pageSize}&code=&name=&sector=&board=`;
         const response = await fetch(url, {
            headers: {
               'User-Agent': 'Mozilla/5.0 (compatible; EmitenHub/1.0)',
               Accept: 'application/json',
               Referer: 'https://www.idx.co.id/',
            },
            signal: AbortSignal.timeout(15000),
         });

         if (!response.ok) break;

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

         start += pageSize;
         const totalRecords = data?.recordsTotal || data?.RecordsTotal || 0;
         if (tickers.length >= totalRecords || stocks.length < pageSize) {
            hasMore = false;
         }

         await new Promise((r) => setTimeout(r, 400));
      } catch {
         hasMore = false;
      }
   }

   return tickers;
}

// Fallback: daftar ~130 emiten populer IDX jika API tidak bisa diakses
function getFallbackTickers(): string[] {
   return [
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
      'JPFA',
      'TBIG',
      'SMRA',
      'INTP',
      'CLEO',
      'MDKA',
      'DNET',
      'HRTA',
      'BNGA',
      'NISP',
      'MEGA',
      'BJTM',
      'BJBR',
      'BDMN',
      'PNLF',
      'MFIN',
      'BBTN',
      'NCKL',
      'MBMA',
      'DSSA',
      'GJTL',
      'LSIP',
      'SGRO',
      'TAPG',
      'SIMP',
      'BUMI',
      'TINS',
      'INCO',
      'VALE',
      'FREN',
      'LINK',
      'MTDL',
      'ARNA',
      'TOTO',
      'KRAS',
      'RALS',
      'MYOR',
      'ULTJ',
      'DLTA',
      'MLBI',
      'CPIN',
      'STTP',
      'FASW',
      'INKP',
      'TKIM',
      'KBLI',
      'SCCO',
      'ADHI',
      'PTPP',
      'WIKA',
      'WSKT',
      'WTON',
      'TOTL',
      'SSIA',
      'DILD',
      'LPKR',
      'MKPI',
      'MTLA',
      'PPRO',
   ];
}

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
   const sessionResult = await validateAndRefreshSession({ cookies, redirect } as any);
   if (!sessionResult.isValid) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
   }

   let body: { isActive?: boolean } = {};
   try {
      body = await request.json();
   } catch {}

   const isActive = body.isActive !== false;

   try {
      // Fetch dari IDX
      let tickers = await fetchAllFromIDX();
      const usedFallback = tickers.length === 0;
      if (usedFallback) {
         tickers = getFallbackTickers();
      }

      // Deduplicate
      const uniqueTickers = [...new Set(tickers)];

      // Cek yang sudah ada di DB
      const existing = await sql`SELECT ticker FROM emiten`;
      const existingSet = new Set(existing.map((r: any) => r.ticker));
      const newTickers = uniqueTickers.filter((t) => !existingSet.has(t));

      // Dapatkan sort_order max
      const maxOrderResult = await sql`SELECT COALESCE(MAX(sort_order), 0) as max_order FROM emiten`;
      const maxOrder = parseInt(maxOrderResult[0]?.max_order || '0');

      // Bulk insert in batches
      const batchSize = 50;
      let inserted = 0;

      for (let i = 0; i < newTickers.length; i += batchSize) {
         const batch = newTickers.slice(i, i + batchSize);
         const rows = batch.map((ticker, idx) => ({
            ticker,
            tag_slug: ticker.toLowerCase(),
            is_active: isActive,
            sort_order: maxOrder + i + idx + 1,
         }));

         await sql`
            INSERT INTO emiten ${sql(rows, 'ticker', 'tag_slug', 'is_active', 'sort_order')}
            ON CONFLICT (ticker) DO NOTHING
         `;
         inserted += batch.length;
      }

      return new Response(
         JSON.stringify({
            success: true,
            total: uniqueTickers.length,
            inserted,
            skipped: existingSet.size,
            usedFallback,
         }),
         { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
   } catch (err: any) {
      console.error('[sync-idx emiten]', err);
      return new Response(JSON.stringify({ error: err.message || 'Sync gagal' }), { status: 500 });
   }
};
