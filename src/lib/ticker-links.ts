import { parse } from 'node-html-parser';
import sql from './db';

// Text inside these elements is never auto-linked (existing links, headings, code, embeds).
const SKIP_TAGS = new Set(['a', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'code', 'pre', 'script', 'style', 'button', 'figcaption']);

// IDX tickers are four uppercase letters; written as a standalone word in article text.
const TICKER_CANDIDATE = /\b[A-Z]{4}\b/g;

const MAX_LINKS = 10;

function stripTags(html: string): string {
   return html.replace(/<[^>]*>/g, ' ');
}

/** Active emiten tickers mentioned (as standalone uppercase words) in the given text. */
export async function findMentionedTickers(text: string): Promise<string[]> {
   const candidates = [...new Set(text.match(TICKER_CANDIDATE) || [])];
   if (candidates.length === 0) return [];
   try {
      const rows = await sql<{ ticker: string }[]>`
         SELECT ticker FROM emiten WHERE is_active = true AND ticker = ANY(${candidates})
      `;
      return rows.map((r) => r.ticker);
   } catch {
      return [];
   }
}

/**
 * Link the first mention of each active emiten ticker in the article body to its
 * /emiten/[ticker] profile page. Only the first occurrence per ticker is linked, text inside
 * existing links/headings/code is left alone, and iframes are passed through untouched.
 * Returns the new HTML and the tickers found, so the page can also list them separately.
 */
export async function linkTickersInContent(content: string): Promise<{ html: string; tickers: string[] }> {
   if (!content) return { html: content, tickers: [] };

   const tickers = await findMentionedTickers(stripTags(content));
   if (tickers.length === 0) return { html: content, tickers };

   try {
      // Same iframe protection as optimizeArticleImages: the parser can mangle embeds.
      const iframes: string[] = [];
      const withPlaceholders = content.replace(/<iframe[^>]*>.*?<\/iframe>/gis, (match) => {
         iframes.push(match);
         return `___TICKER_IFRAME_${iframes.length - 1}___`;
      });

      const root = parse(withPlaceholders);
      const pending = new Set(tickers.slice(0, MAX_LINKS));

      const walk = (node: any) => {
         if (pending.size === 0) return;
         if (node.nodeType === 1) {
            const tag = (node.rawTagName || '').toLowerCase();
            if (SKIP_TAGS.has(tag)) return;
            for (const child of node.childNodes) walk(child);
            return;
         }
         if (node.nodeType !== 3) return;

         let text: string = node.rawText;
         let changed = false;
         for (const ticker of [...pending]) {
            const re = new RegExp(`\\b${ticker}\\b`);
            const match = re.exec(text);
            if (!match) continue;
            const link = `<a href="/emiten/${ticker.toLowerCase()}" class="ticker-link" title="Profil saham ${ticker}">${ticker}</a>`;
            text = text.slice(0, match.index) + link + text.slice(match.index + ticker.length);
            pending.delete(ticker);
            changed = true;
         }
         if (changed) node.rawText = text;
      };
      walk(root);

      const html = root.toString().replace(/___TICKER_IFRAME_(\d+)___/g, (_, i) => iframes[Number(i)]);
      return { html, tickers };
   } catch {
      return { html: content, tickers };
   }
}
