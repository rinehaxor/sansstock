# Action Plan — emitenhub.com

Sequenced by dependency and impact. Full evidence for every item is in `findings/*.md`.

## Phase 1: Critical Fixes (this week)

1. **Audit and fix leaked AI-generation artifacts in published articles.** Run a full-corpus grep against the CMS/DB for patterns: "catatan angka", "Delapan paragraf", "Tujuh paragraf", "kemungkinan salah", "aku tampilkan", "input di bawah", "sebaiknya kamu". Confirmed live on the TINS article (`/saham/837/...`) and the Bakrie Group article (`/saham/835/...`). Fix the TINS profit-growth contradiction (804.7% vs 894.7%) against the source financial statement before republishing. *(Content, GEO — Critical)*
2. **Add a mandatory pre-publish human review gate + automated linter** blocking content containing first/second-person AI meta-commentary, so this class of defect can't recur. *(Content — Critical, blocks item 1 from repeating)*
3. **Consolidate duplicate Organization/WebSite JSON-LD** into one canonical `Organization` (stable `@id`) + one `WebSite` referencing it via `@id`, using the generated snippet in `findings/schema.md`. Fix the logo reference (currently one block wrongly uses `og-image.png`) and pick one `SearchAction` target. *(Schema — Critical)*
4. **Strip `/dashboard/*` and `/portal/*` URLs from the sitemap generator.** Confirmed by both the technical and sitemap agents independently — these are robots.txt-disallowed admin routes that 302 to a login gate. *(Technical, Sitemap — Critical)*
5. **Resolve the duplicate sitemap systems.** Remove `sitemap-index.xml`/`sitemap-0.xml` (or fold its unique indexable URLs into `sitemap.xml`) and declare only one authoritative sitemap set in robots.txt. *(Sitemap — Critical)*

## Phase 2: High-Impact Improvements (weeks 2-3)

6. **Add `/emiten/[ticker]` pages to the sitemap** and fix their canonical bug (`https://emitenhub.com//emiten/BBCA` → `https://emitenhub.com/emiten/bbca` — double slash + wrong case). Depends on item 5 (sitemap consolidation) being done first so the new URLs land in the right file. *(Sitemap, SXO — High)*
7. **Fix the broken `/kategori/` sitemap entry** (301 → `/categories` → 404) — either fix the redirect target or remove from sitemap. *(Technical — High)*
8. **Server-render JSON-LD** instead of client-injecting it via Playwright-only DOM — Astro supports this natively in `.astro` frontmatter/templates. Depends on item 3 (schema consolidation) so you're not server-rendering the duplicate blocks. *(Schema — High)*
9. **Fix LCP prioritization on `/emiten/[ticker]` stock detail pages** — add `fetchpriority="high"`/preload for the true LCP element, matching the pattern already proven at 100/100 on homepage/article templates. *(Performance — High)*
10. **Strengthen author verifiability**: add real photos, genuine per-author bios (credentials, years of experience, `sameAs` LinkedIn/professional links) to replace the current generic boilerplate reused across unrelated beats. *(Content — High, YMYL trust signal)*

## Phase 3: Content & Authority (month 2)

11. **Build a ticker/quote (Tool-type) page template** — live/delayed price, day range, volume, market cap, PER/PBV, embedded TradingView widget (CSP already whitelists it), FinancialProduct/Corporation schema. This is the single highest-leverage SXO fix — it unlocks the site's highest-volume query pattern, currently scoring 23/100 on persona relevance. Depends on item 6 (ticker pages in sitemap with correct canonicals). *(SXO — Critical business impact, High effort)*
12. **Build an evergreen "Jadwal IPO 2026" calendar hub** consolidating all IPOs into one sortable table, cross-linked to existing individual event articles. *(SXO — High)*
13. **Reduce/lazy-load below-the-fold ad iframes** (DoubleClick/AdSense) across all templates; scope the TradingView widget to pages that need it. *(Performance — High)*
14. **Add key-takeaways/summary blocks and question-style sub-headings** to articles to target AI citability (currently the weakest-scored GEO dimension at 25% weight). *(GEO — Medium)*
15. **Audit the 2,260 `/tags/*` archive pages** for thin/doorway content risk; consider noindexing or canonicalizing tags with fewer than ~3 associated articles. *(Sitemap — Medium)*
16. **Add an editorial policy / corrections page** describing the review process and how issues like item 1 get corrected and disclosed. *(Content — Medium)*
17. **Replace homepage `FinancialService` self-typing with `NewsMediaOrganization`.** *(Schema — Medium)*

## Phase 4: Monitoring & Iteration (ongoing)

18. Configure a Google API key (PageSpeed Insights / CrUX / GSC / GA4) so future audits get certified field data instead of structural proxies — current Performance category score is data-limited. *(Process)*
19. Implement IndexNow (key file + publish-pipeline API call) — pairs naturally with existing `news-sitemap.xml` generation, meaningfully speeds up Bing/Yandex/Naver discovery for a high-frequency publisher. *(Technical — Medium)*
20. Fix duplicate/conflicting security headers (two different HSTS values); set each header in exactly one place (recommend Cloudflare edge only). *(Technical — Low)*
21. Add a Cloudflare-level 301 from `www.emitenhub.com` to apex. *(Technical — Low)*
22. Establish YouTube presence and pursue a verified Wikipedia entity — highest-correlation AI-citation brand signals, currently absent. *(GEO — High effort, high long-term ROI)*
23. Re-run `/seo images` for a dedicated alt-text/file-size pass (not independently verified in this audit). *(Images — Low priority follow-up)*
