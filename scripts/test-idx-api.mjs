// Test IDX API endpoints
const symbol = 'BBCA';

async function testEndpoint(label, url, headers = {}) {
   console.log(`\n=== ${label} ===`);
   console.log(`URL: ${url}`);
   try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const res = await fetch(url, { headers, signal: controller.signal });
      clearTimeout(timeout);
      console.log(`Status: ${res.status}`);
      const text = await res.text();
      console.log(`Response (500 chars): ${text.substring(0, 500)}`);
   } catch (err) {
      console.log(`ERROR: ${err.message}`);
   }
}

// IDX endpoints to test
await testEndpoint('IDX GetStockSummary', `https://idx.co.id/primary/StockData/GetStockSummary?stockCode=${symbol}`, {
   'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36',
   Accept: 'application/json, text/plain, */*',
   Referer: 'https://idx.co.id/',
});

await testEndpoint('IDX GetStockData (alternative)', `https://www.idx.co.id/umbraco/Surface/Helper/GetStockData?stockCode=${symbol}`, {
   'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
   Accept: 'application/json, text/plain, */*',
   Referer: 'https://www.idx.co.id/',
});

// Test Yahoo v7/finance/quote (different endpoint from v8/chart)
await testEndpoint('Yahoo v7/finance/quote', `https://query1.finance.yahoo.com/v7/finance/quote?symbols=${symbol}.JK`, {
   'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36',
   Accept: 'application/json',
   Referer: 'https://finance.yahoo.com/',
});

// Test Stooq
await testEndpoint('Stooq CSV', `https://stooq.com/q/d/l/?s=${symbol.toLowerCase()}.jk&i=d`, {
   'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
   Accept: 'text/csv,text/plain,*/*',
});

// Test CNBCINDONESIA quote (scrape)
await testEndpoint('CNBC Indonesia API', `https://www.cnbcindonesia.com/market-data/stocks/${symbol}/chart-data?range=1D`, {
   'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
   Accept: 'application/json',
   Referer: 'https://www.cnbcindonesia.com/',
});
