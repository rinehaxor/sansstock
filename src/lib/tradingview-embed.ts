// Converts a pasted TradingView embed snippet into an iframe URL the article editor can store.
// Article HTML never keeps <script> tags, so script-based widgets are mapped to TradingView's
// iframe endpoints instead. Two snippet formats are supported:
//   - legacy: <script src="https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js">{ "symbol": "IDX:BBCA", ... }</script>
//   - web component (2026): <script type="module" src="https://widgets.tradingview-widget.com/w/en/tv-advanced-chart.js"></script>
//                           <tv-advanced-chart symbol="IDX:HEAL" allow-symbol-change></tv-advanced-chart>

export interface TradingViewEmbed {
   url: string;
   title: string;
   height: string;
}

const CHART_WIDGETS = new Set(['advanced-chart', 'chart', 'symbol-overview']);

function chartUrl(symbol: string, interval: string): string {
   const params = new URLSearchParams({
      frameElementId: `tradingview_${Date.now()}`,
      symbol,
      interval,
      hidesidetoolbar: '0',
      symboledit: '1',
      saveimage: '1',
      toolbarbg: 'f1f3f6',
      theme: 'light',
      style: '1',
      timezone: 'Asia/Jakarta',
      withdateranges: '1',
      locale: 'id',
   });
   return `https://s.tradingview.com/widgetembed/?${params.toString()}`;
}

function miniChartUrl(symbol: string): string {
   // embed-widget pages read their config from the URL hash as JSON
   const config = {
      symbol,
      width: '100%',
      height: '100%',
      locale: 'id',
      dateRange: '12M',
      colorTheme: 'light',
      isTransparent: false,
      autosize: true,
   };
   return `https://s.tradingview.com/embed-widget/mini-symbol-overview/?locale=id#${encodeURIComponent(JSON.stringify(config))}`;
}

/** Returns the iframe equivalent of a TradingView snippet, or null if it is not one we can convert. */
export function parseTradingViewEmbed(code: string): TradingViewEmbed | null {
   if (!/tradingview/i.test(code)) return null;

   let widget: string | null = null;
   let symbol: string | null = null;
   let interval = 'D';

   // Web component format: <tv-advanced-chart symbol="IDX:HEAL" interval="D" ...>
   const component = code.match(/<tv-([a-z0-9-]+)\b([^>]*)>/i);
   if (component) {
      widget = component[1].toLowerCase();
      const attrs = component[2];
      symbol = attrs.match(/\bsymbol\s*=\s*["']([^"']+)["']/i)?.[1] ?? null;
      interval = attrs.match(/\binterval\s*=\s*["']([^"']+)["']/i)?.[1] ?? interval;
   }

   // Legacy script format: JSON config inside the <script> tag
   if (!symbol) {
      symbol = code.match(/"symbol"\s*:\s*"([^"]+)"/)?.[1] ?? null;
      interval = code.match(/"interval"\s*:\s*"([^"]+)"/)?.[1] ?? interval;
      widget = code.match(/embed-widget-([a-z0-9-]+)/i)?.[1]?.toLowerCase() ?? widget ?? 'advanced-chart';
   }

   if (!symbol) return null;

   const isChart = widget ? CHART_WIDGETS.has(widget) : true;
   return {
      url: isChart ? chartUrl(symbol, interval) : miniChartUrl(symbol),
      title: `TradingView Chart - ${symbol}`,
      height: isChart ? '500' : '400',
   };
}

// ─── "Chart Saham" blocks ─────────────────────────────────────────────────────
// Articles store only a marker: <div data-stock-chart="HEAL" data-chart-type="advanced"></div>.
// It is turned into the TradingView iframe at render time, so a future change of chart
// provider or URL format needs one edit here instead of editing every article.

export type StockChartType = 'advanced' | 'mini';

export const STOCK_CHART_HEIGHT: Record<StockChartType, number> = { advanced: 500, mini: 400 };

/** IDX tickers are four letters; anything else is rejected. */
export function normalizeIdxTicker(value: string | null | undefined): string | null {
   const ticker = (value || '').trim().toUpperCase().replace(/^IDX:/, '');
   return /^[A-Z]{4}$/.test(ticker) ? ticker : null;
}

export function stockChartUrl(ticker: string, type: StockChartType): string {
   const symbol = `IDX:${ticker}`;
   return type === 'mini' ? miniChartUrl(symbol) : chartUrl(symbol, 'D');
}
