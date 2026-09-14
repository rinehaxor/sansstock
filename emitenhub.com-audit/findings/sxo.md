# Search Experience Optimization (SXO) Findings -- emitenhub.com

**Analyzed:** 2026-09-11 (FOLLOW-UP -- re-audit of prior findings dated 2026-08-19)
**Methodology:** `skills/seo-sxo` (page-type-taxonomy, user-story-framework, persona-scoring)
**Pages rendered via** `render_page.py --mode auto --json` (Playwright, is_spa=true) + raw HTML fetch for `parse_html.py` element extraction (render_page.py's `content`/`raw_content` fields are preview-truncated to ~500 chars, so title/meta/H1/schema-count extraction used direct HTML fetch of the same URLs; live data payload and text content were verified via `extracted_text`, which is not truncated).

## Scope of This Re-Audit

Prior audit (2026-08-19) flagged two critical/high page-type mismatches:
1. `/tags/bbca` (Blog Post tag-listing) serving "harga saham BBCA" quote-intent queries -- **23/100** persona score, Critical Mismatch.
2. Fragmented single-event NewsArticle IPO coverage with no calendar hub -- **48/100** persona score, Needs Work.

Since then, engineering shipped `/emiten/[ticker]` (quote/profile template) and `/jadwal-ipo` (IPO directory hub). This audit re-scores both against fresh SERP-derived intent for `https://emitenhub.com/emiten/bbca` and `https://emitenhub.com/jadwal-ipo`.

---

## PRIMARY FINDING: Both Prior Critical/High Gaps Are Now Resolved at the Page-Type Level

### Finding 1 (RESOLVED, was Critical): `/emiten/bbca` now matches the Tool/Interactive SERP consensus for ticker-price queries

- **Previous severity:** Critical -- **Current severity:** ALIGNED
- **SERP re-check:** "harga saham BBCA hari ini" and "BBCA harga saham" -- top results remain 100% Tool/Interactive per taxonomy: Ajaib (`ajaib.co.id/saham/aset/BBCA`), Pluang, TradingView, CNBC Indonesia quote, Investing.com, Stockbit, IDNFinancials, BCA's own IR "Harga-Kinerja-Saham" page. Confidence: ~90% (unchanged from prior audit).
- **EmitenHub page type now:** Tool/Interactive. `parse_html.py` on the raw HTML confirms: Title "BBCA - BBCA | Profil Saham & Berita Terkini - EmitenHub", 1 H1, 2 H2, 289 words (appropriately lean -- Tool pages should be utility-first, not copy-heavy), 8 images, 45 internal links, 4 schema blocks (`Corporation`, `ExchangeListing`, `PostalAddress`, `WebPage`, plus site-wide `Organization`/`WebSite`).
- **Rendered content confirms above-the-fold stat grid** (verified via `extracted_text`, which captures the live post-JS DOM): `Rp 6.300 / ▼-1.95% / Pasar tutup / Open Rp 6.400 / Prev Close Rp 6.425 / Day High Rp 6.400 / Day Low Rp 6.300 / Volume 36.60Jt / Market Cap Rp 804.37T / 52W High Rp 8.750 / 52W Low Rp 4.820 / PER (P/E) 13.35x / PBV (P/B) 2.75x / EPS (TTM) Rp 471.832` followed immediately by "Grafik Harga" (chart) with an explicit freshness disclosure ("Sumber: Yahoo Finance · Diperbarui setiap 30 menit") -- this transparency about data delay is itself a trust signal competitors like CNBC/Investing.com's free tiers also disclose.
- **This is now a genuine Tool/Interactive page**, not a workaround: functional dividend-yield calculator ("Kalkulator Dividend Y...") adds an interactive element beyond passive data display, matching the taxonomy's "calculator/generator interface" signal.
- **Remaining gap (see Finding 3):** the page does not yet rank in organic results for "BBCA harga saham" / "site:emitenhub.com BBCA harga saham" -- it was not present in either SERP pull. Page-type alignment is necessary but not sufficient; this is now an authority/indexing-maturity question rather than a page-type problem.
- **Data-quality flaw found:** the "Info Perusahaan" company-profile block renders with empty values for two fields in the extracted text (`- Sektor` and `- Industri` appear with no value following the label, while "Bursa Efek Indonesia" and "Indonesia" correctly populate the exchange/country fields). This looks like a template rendering bug or missing data mapping, not a design choice -- it directly undermines the Trust dimension for this persona (see scoring below) and should be fixed before it erodes credibility across the ~900-ticker template rollout.

### Finding 2 (RESOLVED, was High): `/jadwal-ipo` now matches a real subset of the IPO-calendar SERP pattern

- **Previous severity:** High -- **Current severity:** LOW (largely aligned, with a curation-layer gap)
- **SERP re-check:** "jadwal IPO 2026 BEI" and "daftar IPO saham BEI 2026 lengkap" -- dominant pattern remains **Hybrid** (News + consolidated table/listicle): pluang.com's "6 Saham IPO Juli 2026: Panduan Lengkap" (guide+table), investortrust.id listicles ("15 Perusahaan Siap-Siap Melantai," "13 Perusahaan Antre IPO"), mediaindonesia.com and antaranews.com news articles, Stockbit Snips roundups, and **sahamidx.com's dedicated "Jadwal Penawaran Saham Umum - IPO" table page** -- the closest structural analog to EmitenHub's new page. Confidence: ~60-65% Hybrid, with sahamidx representing the pure-directory subset (~15-20%).
- **EmitenHub page type now:** Tool/reference directory, matching sahamidx's format and exceeding it on schema: `parse_html.py` confirms Title "Jadwal & Riwayat IPO BEI - EmitenHub", 1 H1, 595 words, 68 internal links (cross-linking every row to its `/emiten/[ticker]` profile -- directly closing the "Action" gap flagged in the prior audit), 4 schema blocks including a rich `CollectionPage`/`Event`/`ItemList`/`VirtualLocation` block (12KB, largest schema payload on the site) versus sahamidx which has no comparable structured data.
- **Indexing signal:** a fresh WebSearch for "jadwal ipo bei emitenhub" already surfaces `https://emitenhub.com/jadwal-ipo` in position 2, sandwiched between the pluang guide and EmitenHub's own RANS IPO article -- early evidence the page is indexed and semantically associated with the target intent (this was a branded-adjacent query, not a neutral head-term ranking check, so treat as a leading indicator only, not proof of head-term ranking).
- **Remaining gap:** competitors in the Hybrid majority (pluang, investortrust, Stockbit Snips) layer editorial curation on top of raw data -- "beraset jumbo" categorization, valuation commentary, subscription-window framing ("siap-siap melantai") -- that helps a Consideration-stage user prioritize among many IPOs. EmitenHub's page is a comprehensive, well-linked, sortable **table**, but is still purely data-first with no narrative "what's open now / worth watching" layer at the top. It reads as historical-archive-first (Title: "Jadwal **&** Riwayat," H1 same) rather than forward-looking-opportunity-first.

### Finding 3 (NEW): Neither shipped page yet ranks organically for its head-term query -- page type is fixed, authority/indexing is the next constraint

- **Severity:** Medium
- **Category:** Search Experience / Post-Fix Verification
- **Description:** Both `/emiten/bbca` and `/jadwal-ipo` are now correctly typed and well-built relative to SERP consensus, but a direct WebSearch for "harga saham BBCA hari ini" / "BBCA harga saham" does not surface emitenhub.com anywhere in the top results, and "site:emitenhub.com BBCA harga saham" returned no EmitenHub result at all. This is expected shortly after a page-type launch (new URLs, thin backlink profile, no historical ranking signal to inherit) but means the SXO fix has not yet converted to visible SERP presence. This is now primarily an SEO authority/indexing question, not an SXO page-quality question -- flagging the boundary so effort isn't misapplied to further page redesign when the current blocker is off-page signals and crawl/index maturity.
- **Recommendation:** Recommend `/seo technical` to confirm the new templates are in the sitemap and being crawled/indexed at expected pace across the ~900-ticker set, and `/seo content` or backlink-focused work to build authority signals now that the page type itself is no longer the blocker.

---

## SERP Consensus Summary (Updated)

| Query | Dominant Page Type | Confidence | EmitenHub Page Type (2026-09) | Mismatch Severity | Prior Severity |
|---|---|---|---|---|---|
| harga saham BBCA hari ini / BBCA harga saham | Tool/Interactive (live quote) | ~90% | Tool/Interactive (`/emiten/bbca`) | **ALIGNED** | Critical |
| jadwal ipo 2026 bei / daftar ipo bei 2026 | Hybrid (News + consolidated table), with a Tool/directory subset (sahamidx) | ~60-65% | Tool/directory (`/jadwal-ipo`), matches the directory subset; lacks Hybrid's editorial curation layer | **LOW** | High |
| berita saham hari ini | Blog Post / News Hub | ~90% | Blog Post / News Hub (`/artikel`, `/categories/saham`) -- not re-checked this cycle, no template changes reported | Aligned (authority gap only) | Aligned (unchanged) |

---

## Persona Scoring -- Before / After

### Persona: Ticker Price Checker
- Role: Active retail trader checking BBCA before placing an order
- Goal: Get current price + trend in seconds
- Journey stage: Decision
- SERP evidence: Dominance of Tool-type quote pages (Ajaib, Pluang, TradingView, CNBC, Investing.com, Stockbit)

| Dimension | Before (23/100) | After (2026-09) | Evidence for new score |
|---|---|---|---|
| Relevance | 3/25 | **23/25** | Full stat grid (price, open, prev close, day high/low, volume, market cap, 52W range, PER, PBV, EPS TTM) + chart + dividend calculator directly matches the persona's goal, exceeding several SERP competitors on ratio depth (PER/PBV/EPS not all competitors surface these together). |
| Clarity | 5/25 | **21/25** | Price and % change are the first content in the rendered DOM ("Rp 6.300 ▼-1.95% Pasar tutup"), scannable stat-grid layout below it; chart requires one scroll, in line with competitor norms. |
| Trust | 10/25 | **16/25** | Explicit data-source and freshness disclosure ("Sumber: Yahoo Finance, Diperbarui setiap 30 menit") and Corporation/ExchangeListing schema are strong positives, capped by a data-quality bug: the "Info Perusahaan" Sektor and Industri fields render empty in production. |
| Action | 5/25 | **18/25** | Related news module, dividend-yield calculator, and a "Pantau Portofolio Saham" CTA give this persona clear next steps -- direct fix of the prior audit's flagged Action gap. |
| **Total** | **23/100 (Critical Mismatch)** | **78/100 (Good)** | +55 points |

**Remaining top issue:** empty Sektor/Industri fields in the company-profile block; fix before scaling the template site-wide. **Secondary issue:** page not yet appearing in organic SERPs for this query cluster (Finding 3) -- once fixed, expected to reach Excellent tier (80+) since content-side gaps are now minor.

### Persona: IPO Opportunity Scanner
- Role: Investor deciding which upcoming IPO to subscribe to
- Goal: Compare 2026 IPOs by price range, date, sector
- Journey stage: Consideration
- SERP evidence: pluang, investortrust listicles, sahamidx dedicated table, Stockbit Snips roundups

| Dimension | Before (48/100) | After (2026-09) | Evidence for new score |
|---|---|---|---|
| Relevance | 14/25 | **22/25** | Single page now covers all 257 historical + current IDX IPOs in one sortable/searchable/filterable table (ticker, company, listing date, sector, IPO price, shares offered, underwriter) -- directly serves the compare task the prior audit found blocked. |
| Clarity | 10/25 | **20/25** | Table format is scannable and filterable; capped because the page frames itself as historical-archive-first ("Jadwal & Riwayat") rather than surfacing "open/upcoming now" at the top for a time-boxed Consideration-stage user. |
| Trust | 16/25 | **18/25** | Rich `Event`/`ItemList`/`CollectionPage` schema (12KB, most structured data on the site) and underwriter/price sourcing build credibility; no visible last-updated timestamp on the page itself (unlike the ticker page's explicit freshness line). |
| Action | 8/25 | **15/25** | All 68 internal links cross-link IPO rows to the corresponding `/emiten/[ticker]` profile pages -- directly closes the prior audit's flagged cross-linking gap -- but there's no "monitor next IPO" / subscription-window CTA for open bookbuilding periods. |
| **Total** | **48/100 (Needs Work)** | **75/100 (Good)** | +27 points |

**Remaining top issue:** no "what's open/closing soon" curation layer at the top of the table -- the Hybrid-format competitors (pluang, investortrust) win on this dimension by adding narrative prioritization on top of raw data. **Recommended fix:** add a "IPO Aktif & Akan Datang" filtered/pinned section above the full historical table, defaulting the sort/filter to upcoming and recently-listed IPOs.

### Persona: Daily News Reader (not re-audited this cycle -- no template changes reported)
Carried forward from 2026-08-19 at **65/100 (Good)**; recommend re-verification only if `/artikel` or byline templates change.

### Persona: IPO Risk-Evaluator (not re-audited this cycle)
Carried forward from 2026-08-19 at **57/100 (Needs Work)**; the RANS IPO article's contextual link to risk-education content ("Kenapa Harga Saham IPO Sering Turun Setelah Listing?") was not re-checked. Worth a follow-up now that `/jadwal-ipo` exists as a potential cross-link target from both directions.

### Systemic Issues (Updated)
- **Action dimension improved significantly** for the two rebuilt personas (5-8/25 to 15-18/25), driven directly by the new cross-linking between `/jadwal-ipo` rows and `/emiten/[ticker]` profiles -- the two shipped features reinforce each other.
- **Trust dimension is now capped by data-quality execution bugs** (empty Sektor/Industri fields) rather than by page-type or schema absence -- a shift from a structural problem to a QA problem.
- **Named-author byline gap** ("Tim Redaksi Emitenhub") flagged in the prior audit was not addressed and still caps the News Reader and Risk-Evaluator personas' Trust scores.

### Priority Actions
1. Fix the empty Sektor/Industri data-mapping bug on `/emiten/[ticker]` (affects Trust score across the full ~900-ticker template, not just BBCA) -- quick QA-level fix with outsized impact given the template's scale.
2. Add an "IPO Aktif & Akan Datang" curated/filtered view above the full historical table on `/jadwal-ipo` to close the remaining Clarity/Relevance gap versus Hybrid-format competitors.
3. Verify indexing/crawl status of both new templates (Finding 3) via `/seo technical`, since page-type alignment is no longer the blocker -- visibility now depends on crawl coverage and authority signals.
4. Re-audit the Daily News Reader and IPO Risk-Evaluator personas and add named-author bylines with credentials (carried-forward action from the prior audit, still outstanding).

---

## Limitations

- SERP results were gathered via WebSearch (Google-backed), not direct SERP-API scraping; exact ranking positions, PAA box contents, and AI Overview presence for these queries could not be independently confirmed beyond the returned organic link set.
- `render_page.py`'s `content`/`raw_content` JSON fields are preview-truncated (~500 chars); title/meta/H1/schema-count extraction for this audit used a direct raw HTML fetch of the same URLs rather than the truncated JSON payload. `extracted_text` (untruncated) was used to verify the live rendered stat-grid content and confirm it is not a client-side-only artifact invisible to crawlers with limited JS budget.
- Only 2 target pages were deep-analyzed this cycle (`/emiten/bbca`, `/jadwal-ipo`); the Daily News Reader and IPO Risk-Evaluator personas were carried forward from the prior audit without re-verification, since no template changes were reported for `/artikel` or article bylines.
- Whether the live price data (TradingView scanner endpoint, 30-min Yahoo Finance delay) is legally/commercially sufficient for scale across ~900 tickers, and Core Web Vitals/mobile rendering performance for the new chart component, were not assessed here -- see `/seo technical` or `/seo google` if present in this audit.
- Organic ranking position for the target head-terms could not be confirmed as "not ranking" with certainty (WebSearch returns a bounded result set, not full SERP depth) -- treat Finding 3 as "not visible in top ~10" rather than definitively unranked.

---

Cross-references: recommend `/seo technical` to verify crawl/index status of the new `/emiten/[ticker]` and `/jadwal-ipo` templates at scale; `/seo content` for named-author E-E-A-T work (carried forward) and for editorial-curation content on `/jadwal-ipo`; `/seo schema` to confirm the `Corporation`/`ExchangeListing` schema choice on ticker pages is optimal versus alternatives (e.g., `FinancialProduct`).

Generate a PDF report? Use `/seo google report`.
