import { STOCK_CHART_HEIGHT, normalizeIdxTicker, stockChartUrl, type StockChartType } from './tradingview-embed';

// Matches the editor's "Chart Saham" marker: <div data-stock-chart="HEAL" data-chart-type="advanced"></div>
const MARKER = /<div\b([^>]*\bdata-stock-chart\s*=\s*["'][^"']*["'][^>]*)>\s*<\/div>/gi;

function escapeAttr(value: string): string {
   return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

/**
 * Replace every Chart Saham marker in article HTML with the TradingView iframe plus a link to
 * the emiten profile. Markers with an invalid ticker are dropped rather than rendered.
 */
export function renderStockCharts(html: string): string {
   if (!html || !html.includes('data-stock-chart')) return html;

   return html.replace(MARKER, (_match, attrs: string) => {
      const ticker = normalizeIdxTicker(/\bdata-stock-chart\s*=\s*["']([^"']*)["']/i.exec(attrs)?.[1]);
      if (!ticker) return '';
      const type: StockChartType = /\bdata-chart-type\s*=\s*["']mini["']/i.test(attrs) ? 'mini' : 'advanced';
      const src = escapeAttr(stockChartUrl(ticker, type));
      const profile = `/emiten/${ticker.toLowerCase()}`;

      return (
         `<figure class="stock-chart not-prose" data-ticker="${ticker}">` +
         `<iframe src="${src}" width="100%" height="${STOCK_CHART_HEIGHT[type]}" title="Grafik harga saham ${ticker}" loading="lazy" frameborder="0" allowfullscreen></iframe>` +
         `<figcaption>Grafik harga saham ${ticker} · <a href="${profile}">Lihat profil &amp; berita ${ticker} →</a></figcaption>` +
         `</figure>`
      );
   });
}
