/**
 * Script Pengujian Data Saham BEI via TradingView Public Scanner API & Yahoo Query2
 * Jalankan dengan: node scripts/test-vps-fetch.mjs
 */

async function testFetch(tickers = ['BBCA', 'BBRI', 'TLKM', 'ASII', 'ICBP']) {
   console.log('🔍 Memulai pengujian fetch data saham BEI...');

   // 1. Price Scan via TradingView
   const formattedTickers = tickers.map((t) => `IDX:${t.toUpperCase().replace('.JK', '')}`);
   try {
      const res = await fetch('https://scanner.tradingview.com/indonesia/scan', {
         method: 'POST',
         headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36',
         },
         body: JSON.stringify({
            symbols: { tickers: formattedTickers },
            columns: ['name', 'close', 'change', 'change_abs', 'volume', 'high', 'low', 'open'],
         }),
      });

      if (res.ok) {
         const json = await res.json();
         console.log('✅ TradingView Scanner Price Data OK:\n');
         for (const item of json.data || []) {
            const d = item.d;
            console.log(`   Saham: ${d[0]} | Price: Rp ${d[1]} | Change: ${d[2]?.toFixed(2)}%`);
         }
      }
   } catch (e) {
      console.error('❌ TV Scanner Error:', e);
   }

   console.log('\n--------------------------------------------------');
   console.log('🔍 Memulai pengujian fetch Histori via Yahoo Query2...');

   for (const ticker of tickers) {
      try {
         const url = `https://query2.finance.yahoo.com/v8/finance/chart/${ticker}.JK?interval=1d&range=1y`;
         const res = await fetch(url, {
            headers: {
               'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36',
               Accept: 'application/json',
            },
         });

         if (!res.ok) {
            console.error(`❌ Yahoo Query2 ${ticker} Error: HTTP ${res.status}`);
            continue;
         }

         const json = await res.json();
         const result = json?.chart?.result?.[0];
         const pointsCount = result?.timestamp?.length ?? 0;
         console.log(`✅ Yahoo Query2 Histori ${ticker}: ${pointsCount} titik data`);
      } catch (e) {
         console.error(`❌ Yahoo Query2 ${ticker} Error:`, e);
      }
   }
}

testFetch();
