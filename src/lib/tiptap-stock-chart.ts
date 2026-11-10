import { Node, mergeAttributes } from '@tiptap/core';
import { normalizeIdxTicker, stockChartUrl, type StockChartType } from './tradingview-embed';

declare module '@tiptap/core' {
   interface Commands<ReturnType> {
      stockChart: {
         setStockChart: (options: { ticker: string; type?: StockChartType }) => ReturnType;
      };
   }
}

/**
 * "Chart Saham" block. Saved HTML is only a marker:
 *   <div data-stock-chart="HEAL" data-chart-type="advanced"></div>
 * The article page turns it into the TradingView iframe (see renderStockCharts), and the
 * editor shows a live preview through the node view below.
 */
export const StockChart = Node.create({
   name: 'stockChart',
   group: 'block',
   atom: true,
   draggable: true,

   addAttributes() {
      return {
         ticker: {
            default: null,
            parseHTML: (el) => normalizeIdxTicker(el.getAttribute('data-stock-chart')),
            renderHTML: (attrs) => ({ 'data-stock-chart': attrs.ticker }),
         },
         type: {
            default: 'advanced',
            parseHTML: (el) => (el.getAttribute('data-chart-type') === 'mini' ? 'mini' : 'advanced'),
            renderHTML: (attrs) => ({ 'data-chart-type': attrs.type }),
         },
      };
   },

   parseHTML() {
      return [{ tag: 'div[data-stock-chart]' }];
   },

   renderHTML({ HTMLAttributes }) {
      return ['div', mergeAttributes(HTMLAttributes, { class: 'stock-chart-embed' })];
   },

   addCommands() {
      return {
         setStockChart:
            ({ ticker, type = 'advanced' }) =>
            ({ commands }) => {
               const clean = normalizeIdxTicker(ticker);
               if (!clean) return false;
               return commands.insertContent({ type: this.name, attrs: { ticker: clean, type } });
            },
      };
   },

   addNodeView() {
      return ({ node }) => {
         const dom = document.createElement('div');
         dom.className = 'stock-chart-editor-preview';
         dom.contentEditable = 'false';

         const label = document.createElement('div');
         label.className = 'stock-chart-editor-label';
         const ticker: string = node.attrs.ticker || '????';
         const type: StockChartType = node.attrs.type === 'mini' ? 'mini' : 'advanced';
         label.textContent = `📈 Chart Saham: ${ticker} (${type === 'mini' ? 'Ringkas' : 'Lengkap'})`;
         dom.appendChild(label);

         if (node.attrs.ticker) {
            const iframe = document.createElement('iframe');
            iframe.src = stockChartUrl(node.attrs.ticker, type);
            iframe.width = '100%';
            iframe.height = type === 'mini' ? '260' : '320';
            iframe.title = `Chart saham ${ticker}`;
            iframe.setAttribute('frameborder', '0');
            iframe.setAttribute('loading', 'lazy');
            // Keep clicks in the editor selecting the block instead of going into the chart
            iframe.style.pointerEvents = 'none';
            dom.appendChild(iframe);
         }

         return { dom };
      };
   },
});
