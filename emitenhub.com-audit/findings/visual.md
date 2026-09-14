# Visual / Above-the-Fold Audit — emitenhub.com (follow-up, post-rebrand fix)

Date: 2026-09-11
Tool: Playwright (claude-seo capture_screenshot.py), viewports: desktop 1920x1080, laptop 1366x768, tablet 768x1024, mobile 375x812

Pages tested:
- Homepage — https://emitenhub.com
- Article — https://emitenhub.com/saham/963/btn-bbtn-bidik-dividen-payout-20-persen-laba-semester-i-melonjak-408
- Emiten quote page — https://emitenhub.com/emiten/bbca
- New page — https://emitenhub.com/jadwal-ipo

Screenshots saved under `emitenhub.com-audit/screenshots/{home,article,emiten_bbca,jadwal_ipo}/emitenhub_com_{desktop,laptop,tablet,mobile}.png` (plus `emiten_bbca_retry/emitenhub_com_mobile.png` as a repeat-capture used to confirm a bug).

## 1. Header logo sizing fix — CONFIRMED FIXED

The new tightly-cropped "EmitenHub" mark now renders at a sane size on every viewport tested (desktop, laptop, tablet, mobile). The logo sits comfortably inside the fixed header with balanced vertical padding, does not touch or overflow into the TradingView ticker-tape bar beneath it, and there is a clean horizontal divider between header and ticker tape on desktop/laptop/tablet. On mobile the logo is centered in the header next to the hamburger icon and is also correctly sized (no overflow, no clipping). Verified on homepage, article, emiten/bbca, and jadwal-ipo — consistent across all four pages. This bug is resolved.

## 2. TradingView ticker tape

- Desktop/laptop/tablet: ticker tape renders as a single-row horizontal marquee immediately below the header, showing ticker/price/change chips (BMRI, CUAN, CDIA, ANTM, ADRO, BBCA, BBNI, etc.) with correct red/green coloring. Chips at the left/right edges are naturally clipped by the marquee viewport (expected marquee behavior, not a bug), and a small TradingView "TV" logo is visible at the right edge as expected for the free widget.
- Mobile: the ticker tape widget is not shown on the homepage/article/jadwal-ipo mobile layouts (appears intentionally hidden on narrow viewports, which is reasonable given screen real estate) — no blank space or layout gap results from its absence on those three pages.

## 3. Layout issues found

### 3a. (New/pre-existing, not part of the logo fix) Mobile-only blank gap on /emiten/[ticker] pages — needs engineering attention
On `/emiten/bbca` at the 375x812 mobile viewport, there is a large (~800px) empty blank block between the header and the "Beranda / Emiten / BBCA" breadcrumb / content. This was reproduced twice (including a repeat capture with an extended 20s timeout), so it is not a one-off network hiccup. The same page renders correctly with no gap at laptop (1366px) and tablet (768px) widths, and the homepage/article/jadwal-ipo pages show no equivalent gap at mobile width — so this is specific to the emiten quote page's mobile layout. The page HTML shows the quote page embeds a `tradingview-widget-container` (a TradingView mini/symbol-overview style widget) near the top of the page; the most likely cause is that this widget's container reserves a fixed height via CSS but the widget's iframe/script is failing to initialize or is being suppressed at the mobile viewport width, leaving the reserved space blank instead of collapsing or showing a fallback. Recommend checking the TradingView embed's mobile behavior/JS console errors and either fixing the widget to load on mobile or removing its reserved height when hidden.
Screenshot: `screenshots/emiten_bbca/emitenhub_com_mobile.png` and `screenshots/emiten_bbca_retry/emitenhub_com_mobile.png`.

### 3b. Floating toast/pill overlapping sidebar content on article page (desktop)
On the article page at desktop width, a small pill-shaped element reading "✕ Ekonomi" (styled like an orange/amber-bordered toast with a close icon) is floating fixed in the bottom-right of the viewport, overlapping the "Temukan lebih banyak" (internal-links/discovery) sidebar widget's "Saham" row. This looks like a stray/mis-positioned UI element (possibly a debug toast, notification, or leftover breadcrumb category chip that should be inline rather than fixed-positioned) rather than an intentional design element. Worth a quick look — low severity (doesn't block core content) but is a visible layout defect on a content page.
Screenshot: `screenshots/article/emitenhub_com_desktop.png` (bottom-right corner).

## 4. Above-the-fold assessment

- Homepage: primary content ("Temukan lebih banyak" internal-link module + top news cards) visible above the fold on desktop; on mobile, the discovery module also appears immediately, with the lead article card partially visible. No obvious primary "H1 + CTA" hero — homepage is news-card led, which is consistent with a news/media site pattern rather than a product landing page, so this is likely by design.
- Article page: headline, "Ringkasan Cepat" (quick summary) box, byline, and lead image all above/near the fold on both desktop and mobile — good.
- Emiten/bbca: on desktop, ticker/price, OHLC stats, and chart are visible without scrolling — good above-the-fold data density. On mobile, the blank-gap bug (3a) pushes the actual price content below the fold, which is a real above-the-fold regression until fixed.
- Jadwal-ipo (new page): heading, description, year filter chips, search box, and start of the IPO table are all visible/near the fold on desktop; on mobile the heading, filters and "Temukan lebih banyak" module are visible with the data table just below the fold — reasonable.

## 5. Mobile responsiveness / menu

- No horizontal scroll observed on any of the four pages at 375px width.
- Hamburger menu icon (three horizontal lines) is present and appropriately sized in the top-right of the mobile header on all pages tested; icon target looks touch-friage sized (~40x40px visually, close to the 48px guideline — worth double-checking actual hit area in code but no visual issue).
- Base font sizes on mobile look readable (~16px+ for body copy, larger for headings) — no zoom-to-read issues observed.
- Year-filter chips and search box on jadwal-ipo mobile stack cleanly with adequate spacing/touch target size.

## Summary of action items
1. Header logo sizing — fixed, verified, no further action needed.
2. Investigate and fix the mobile-only blank gap on `/emiten/[ticker]` pages (TradingView widget likely failing to render on mobile viewport) — medium priority, real above-the-fold regression on a key template.
3. Investigate the floating "Ekonomi" toast/pill overlapping the sidebar on article pages (desktop) — low priority, cosmetic.
