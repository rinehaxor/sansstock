/**
 * Script Pengujian Data Saham BEI via TradingView Public Scanner API
 * Jalankan dengan: node scripts/test-vps-fetch.mjs
 */

async function testFetch(tickers = ['BBCA', 'BBRI', 'TLKM', 'ASII', 'ICBP']) {
   console.log('🔍 Memulai pengujian fetch data saham BEI via TradingView Public API...');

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

      if (!res.ok) {
         console.error(`❌ HTTP Error: ${res.status} ${res.statusText}`);
         return;
      }

      const json = await res.json();
      console.log('✅ SUKSES! Data berhasil didapatkan tanpa blokir IP/429:\n');

      for (const item of json.data || []) {
         const d = item.d;
         const ticker = d[0];
         const price = d[1];
         const changePercent = d[2]?.toFixed(2);
         const changeAbs = d[3];
         const volume = d[4]?.toLocaleString('id-ID');
         const high = d[5];
         const low = d[6];
         const open = d[7];

         console.log(`📌 Saham: ${ticker}`);
         console.log(`   Harga Terkini: Rp ${price.toLocaleString('id-ID')}`);
         console.log(`   Perubahan: ${changeAbs >= 0 ? '+' : ''}${changeAbs} (${changePercent}%)`);
         console.log(`   Open: ${open} | High: ${high} | Low: ${low}`);
         console.log(`   Volume: ${volume} lembar`);
         console.log('--------------------------------------------------');
      }
   } catch (err) {
      console.error('❌ Terjadi kesalahan:', err);
   }
}

testFetch();
