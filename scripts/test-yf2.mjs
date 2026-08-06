import yahooFinance from 'yahoo-finance2';

// yahoo-finance2 v3 require instantiating
const yf = new yahooFinance();

async function test() {
   console.log('Testing yahoo-finance2 for BBCA.JK...');
   try {
      const quote = await yf.quote('BBCA.JK');
      console.log('--- Quote Result ---');
      console.log('Symbol:', quote.symbol);
      console.log('Price:', quote.regularMarketPrice);
      console.log('Prev Close:', quote.regularMarketPreviousClose);
      console.log('Change:', quote.regularMarketChange);
      console.log('Change Percent:', quote.regularMarketChangePercent);

      console.log('\n--- Historical Result ---');
      const chart = await yf.chart('BBCA.JK', { period1: '2024-01-01', interval: '1d' });
      console.log('Chart quotes count:', chart.quotes?.length);
   } catch (err) {
      console.error('Error fetching via yahoo-finance2:', err);
   }
}

test();
