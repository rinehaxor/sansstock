# Full SEO Audit — emitenhub.com

Audit date: 2026-08-19
Business type: Publisher (Indonesian stock/IPO/market news and data site), YMYL (financial) content
Method: Automated crawl + 7 specialist sub-agents (technical, content/E-E-A-T, schema, sitemap, performance, GEO/AI-search, SXO). No Google API (PSI/CrUX/GSC/GA4) or Moz/Bing backlink credentials were configured, so field-data and backlink-profile depth is limited — noted throughout.

## SEO Health Score: 64/100

| Category | Weight | Score | Weighted |
|---|---|---|---|
| Technical SEO | 22% | 78/100 | 17.2 |
| Content Quality | 23% | 55/100 | 12.7 |
| On-Page SEO | 20% | 65/100 | 13.0 |
| Schema / Structured Data | 10% | 50/100 | 5.0 |
| Performance (CWV) | 10% | 55/100 | 5.5 |
| AI Search Readiness (GEO) | 10% | 68/100 | 6.8 |
| Images | 5% | 85/100 | 4.3 |
| **Total** | | | **64.4 ≈ 64/100** |

Content Quality and Schema are the biggest drags on the score, both due to one shared root cause below.

---

## Top 5 Critical Issues

1. **Leaked AI-generation meta-commentary published live in article bodies** (Content, GEO). At least 2 sampled articles contain unedited LLM assistant notes in the visible text and `NewsArticle.articleBody` JSON-LD, including a self-contradictory statistic (804.7% vs 894.7% profit growth) never reconciled. This is a systemic publishing-pipeline defect on YMYL financial content, not a one-off typo — treat as a production bug, not just an SEO finding.
2. **Duplicate, conflicting Organization/WebSite JSON-LD on every page** (Schema). Two `WebSite` blocks with contradictory `SearchAction` targets and up to three `Organization` blocks (one using the OG image as the logo) confuse entity resolution and risk losing the Sitelinks Search Box.
3. **Sitemap leaks disallowed admin/CMS URLs** (Technical + Sitemap, found independently by both agents). `sitemap-0.xml` lists 17 `/dashboard/*` and `/portal/access/` URLs that robots.txt explicitly disallows and that redirect to a login gate.
4. **Duplicate/conflicting sitemap systems**. `sitemap-index.xml` → `sitemap-0.xml` (34 static URLs, no lastmod) and `sitemap.xml` (3,164 dynamic URLs) are declared independently with zero overlap — non-standard and risks under-crawling the real content sitemap.
5. **No stock-quote/tool page type exists** (SXO). `/emiten/[ticker]` pages exist but are entirely absent from all sitemaps, have a broken double-slash/wrong-case canonical, and the site has no live-price "Tool" page type at all — blocking it from ranking on its single highest-volume query pattern ("harga saham [TICKER] hari ini"), where competitors (TradingView, Stockbit, Ajaib) dominate ~90% of results.

## Top 5 Quick Wins

1. Strip `/dashboard/*` and `/portal/*` URLs from the sitemap generator (Technical/Sitemap — Critical, low effort).
2. Fix the broken `/kategori/` sitemap entry (301 → `/categories` → 404) (Technical — High, low effort).
3. Consolidate duplicate Organization/WebSite JSON-LD into one canonical block per the generated snippet in `findings/schema.md` (Schema — Critical, low-medium effort).
4. Fix the `/emiten/[ticker]` canonical bug (`https://emitenhub.com//emiten/BBCA` → should be `https://emitenhub.com/emiten/bbca`) (Sitemap/SXO — High, low effort).
5. Run a full-corpus grep across the CMS for leaked AI meta-commentary strings ("catatan angka", "Delapan paragraf", "kemungkinan salah", "aku tampilkan", "input di bawah") and add a pre-publish linter (Content/GEO — Critical, low effort for the fix, medium for backlog remediation).

---

## Category Detail

Full evidence, severities, and code/JSON-LD snippets are in `findings/*.md`. Summary per category:

### Technical SEO — 78/100
Strong baseline: valid sitemaps, HTTPS enforced, strong CSP/HSTS, clean URL slugs, viewport meta present, confirmed full SSR (the `is_spa:true` tooling flag is a false positive — non-JS crawlers see complete content). Issues: sitemap leaks disallowed admin URLs (High), broken `/kategori/` redirect chain (High), missing canonical on `/underwriters/` (Medium), IndexNow not implemented (Medium), duplicate/conflicting security headers — two different HSTS values (Low), `www` subdomain serves 200 instead of redirecting to apex (Low).
→ `findings/technical.md`

### Content Quality / E-E-A-T — 55/100 (heuristic)
Underlying prose quality is genuinely good (86-97/100 on automated filler/density heuristics, fact-dense with specific figures). The score is dragged down almost entirely by two findings: (1) **Critical** — leaked, self-contradictory AI-generation artifacts live in published articles; (2) **High** — weak author verifiability for YMYL content (`/author/rio-henanto` has no photo, no `sameAs` links, generic boilerplate bio reused across unrelated beats). Freshness signals are strong (accurate published/modified timestamps). No dedicated editorial/corrections policy page exists.
→ `findings/content.md`

### On-Page SEO — 65/100 (synthesized from technical + sitemap findings)
Canonical bugs on `/emiten/[ticker]` (double-slash + case mismatch) and missing canonical on `/underwriters/`; trailing-slash and non-trailing-slash article URLs both return 200 without redirect (soft duplication risk, low severity since canonical is consistent); 2,260 `/tags/*` archive pages (71% of the content sitemap) are a doorway-page-risk at scale and need a content-depth audit.
→ `findings/sitemap.md`, `findings/technical.md`

### Schema / Structured Data — 50/100
NewsArticle and BreadcrumbList implementations are strong passes. But: JSON-LD is injected client-side only (not server-rendered, despite the site being Astro and fully capable of SSR-ing it) — High severity, since non-JS crawlers/social scrapers see zero schema; duplicate/conflicting Organization and WebSite blocks with contradictory SearchAction targets — Critical; homepage misleadingly self-types as `FinancialService` (should be `NewsMediaOrganization`) — Medium.
→ `findings/schema.md`

### Performance (CWV) — 55/100 (data-limited — no PSI/CrUX API key configured)
No certified field or lab CWV numbers could be obtained in this environment (local Chromium/CDP setup issue). Structural risk flags: heavy ad/iframe load (12-20 iframes per page, mostly DoubleClick/AdSense) is a likely LCP/INP risk; stock detail page (`/emiten/bbca`) lacks LCP preload/`fetchpriority` prioritization that homepage/article templates already have correctly (100/100 vs 75/100); CLS risk is low on sampled markup (all images have explicit width/height) but ad-slot injection is an unverified remaining risk. **Recommend configuring a Google API key and re-running for certified numbers.**
→ `findings/performance.md`

### AI Search Readiness (GEO) — 68/100
Strong technical foundation: AI crawlers (GPTBot, ClaudeBot, PerplexityBot, Google-Extended) explicitly allowed in robots.txt, `llms.txt` present and well-formed with attribution/freshness disclosures, confirmed SSR for non-JS crawlers. Held back by the same Critical leaked-AI-artifact issue as Content, weak passage-level structure (no question-style headings, no key-takeaways blocks for AI extraction), and absence of the two highest-correlation brand signals (YouTube presence, verified Wikipedia entity).
→ `findings/geo.md`

### Search Experience (SXO) — informational, not scored in the health-score weighting
Critical page-type mismatch: no stock-quote/Tool page exists for ticker-price queries (the site's highest-volume query pattern), only a blog-tag listing. IPO coverage is fragmented single-event articles vs. competitors' consolidated calendar hubs (High). Daily-news format is correctly aligned with SERP consensus but trails incumbents on authority (Medium). Persona scoring: Ticker Price Checker 23/100 (Critical Mismatch), IPO Opportunity Scanner 48/100, IPO Risk-Evaluator 57/100, Daily News Reader 65/100 (Good).
→ `findings/sxo.md`

### Images — 85/100 (inferred from performance findings; no dedicated image agent run)
All sampled `<img>` tags across homepage/article/stock pages have explicit width/height and mostly `aspect-ratio` — the single biggest common cause of image-driven CLS is already handled correctly, likely enforced by Astro's `<Image>` component. Homepage/article hero images use WebP, correct srcset/sizes, and `fetchpriority="high"` with matching preload hints. Not independently re-verified for alt-text coverage or file-size optimization — recommend `/seo images` as a follow-up if deeper coverage is wanted.

---

## Data Limitations

- No Google API credentials configured → no PSI/CrUX/GSC/GA4 field data; Performance category is lab/structural-proxy only.
- No Moz/Bing Webmaster API keys → backlink profile limited to Common Crawl basic tier (not run as a dedicated agent in this pass).
- Local Chromium/CDP setup issue prevented direct LCP/CLS/INP capture; performance findings are evidence-based proxies, not certified numbers.

See `ACTION-PLAN.md` for the prioritized, sequenced remediation plan.
