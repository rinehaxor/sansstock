# GEO / AI Search Readiness Findings — emitenhub.com

Audit date: 2026-09-11 (follow-up to 2026-08-19 audit)
Category: AI Search Readiness (GEO/AEO)

## GEO Health Score: 78/100 (up from 68/100)

| Dimension | Weight | Score | Change | Notes |
|---|---|---|---|---|
| Citability | 25% | 74/100 | +12 | "Ringkasan Cepat" key-takeaways box now live on all sampled articles; still no question-style H2/H3 sub-headings (explicitly deferred) |
| Structural Readability | 20% | 60/100 | +5 | Summary block is a genuine self-contained answer block; body still one long undifferentiated block with only 1 real content H3 |
| Multi-Modal Content | 15% | 60/100 | 0 | Unchanged — no video/YouTube embeds found |
| Authority & Brand Signals | 20% | 88/100 | +18 | AI-generation artifacts (Finding 1 in prior audit) confirmed fixed; Organization/WebSite schema consolidated into single `@graph` in Layout.astro with `sameAs`, `knowsAbout`, `contactPoint` |
| Technical Accessibility | 20% | 96/100 | +1 | robots.txt unchanged and correct; sitemap admin-URL leak (prior Finding 4) fully resolved |

---

## Finding 1 (RESOLVED) — AI-generation meta-commentary no longer present
**Severity:** Was Critical, now closed
**Category:** Authority & Brand Signals / Content Quality

Re-checked the two articles previously confirmed to have leaked LLM meta-commentary ("aku tampilkan...", "input di bawah", "Tujuh/Delapan paragraf"):
- `saham/837/saham-timah-tins-tancap-gas-laba-meledak-target-harga-rp4800` — clean, opens directly with "Emitenhub.com - Saham PT Timah Tbk (TINS) melanjutkan laju kencangnya..."
- `saham/835/rapor-emiten-grup-bakrie-terbelah-semester-i-2026` — clean

Also spot-checked 3 additional recent articles from `news-sitemap.xml` (BBTN, a target-price-revision piece, MEDC) — no artifact patterns found in any. No further action needed here, but recommend keeping the pre-publish lint suggested previously as a permanent regression guard rather than a one-time fix, since this is exactly the kind of issue that can silently reappear if the generation pipeline changes.

**Recommendation:** No further action beyond keeping/automating the lint check. Consider a scheduled (e.g. weekly) regex sweep of the full article corpus as a cheap ongoing safety net.
**Effort:** Low (maintenance only)

---

## Finding 2 — robots.txt: AI crawler access still well-configured (re-verified live)
**Severity:** Informational (no action needed)
**Category:** Technical Accessibility

Live fetch of `https://emitenhub.com/robots.txt` today confirms no regression: `User-agent: *` → `Allow: /` with only `/dashboard/`, `/portal/`, `/api/` disallowed. Explicit blocks for Googlebot/Googlebot-News mirror the same allow pattern. This matches the prior audit; GPTBot, ClaudeBot, PerplexityBot, OAI-SearchBot (inherits wildcard) remain unblocked. The robots.txt comment now also documents that `sitemap-index.xml` is the single authoritative index referencing `sitemap.xml`, `news-sitemap.xml`, and `image-sitemap.xml`.

**Recommendation:** No fix required. Still optionally add an explicit OAI-SearchBot line for documentation clarity (low priority, cosmetic).
**Effort:** Low (optional)

---

## Finding 3 — llms.txt: now spec-compliant (verified live, matches described rewrite)
**Severity:** Was informational-positive with a real compliance gap; now fully resolved
**Category:** Citability / Technical Accessibility

`https://emitenhub.com/llms.txt` (and `public/llms.txt` in source) now follows the llms.txt spec correctly:
- Single `# EmitenHub` H1 (previously multiple H1s)
- Blockquote (`>`) summary directly under the H1
- Proper `## H2` sections: Main Sections, Sitemap, Contact, Usage Policy, Data Freshness, Optional
- All links use proper Markdown `[label](url)` syntax (previously bare URLs that a link-detection audit tool flagged as containing no links) — confirmed 12 properly-formatted markdown links across the file
- Retains the strong usage/attribution policy, data-freshness disclosure, and investment disclaimer from before

This directly fixes the compliance gap noted as a risk in the prior audit's context and should now be correctly parsed by any llms.txt-aware crawler or link-extraction tool.

**Recommendation:** No fix required. Optionally add an RSL 1.0 license block once adoption matures (still absent, still low priority).
**Effort:** Low (optional, low priority)

---

## Finding 4 (RESOLVED) — Sitemap no longer exposes admin/dashboard URLs; full article/emiten coverage added
**Severity:** Was Medium, now closed
**Category:** Technical Accessibility

The old `sitemap-0.xml` (33 static URLs including `/dashboard/*` and `/portal/access/`) is no longer referenced by `sitemap-index.xml`. The index now points to exactly three sitemaps: `sitemap.xml`, `news-sitemap.xml`, `image-sitemap.xml` — matching the updated robots.txt comment. A full scan of the new `sitemap.xml` (14,600+ lines) found **zero** `/dashboard/` or `/portal/` entries, and confirmed broad evergreen coverage previously missing: 965 `/emiten/` profile URLs, 770 `/saham/` article URLs, plus `/tags/`, `/underwriters/`, `/market/`, `/investasi/`, `/nasional/`, `/international/`, `/pasar/`, `/ekonomi/`, `/teknologi/`, `/news/`, and `/categories/`. This directly addresses the long-tail discoverability gap flagged previously — AI crawlers without deep recrawl budgets can now discover evergreen emiten profiles via sitemap rather than relying solely on internal linking.

**Recommendation:** No fix required.
**Effort:** N/A

---

## Finding 5 — Server-side rendering still confirmed; content fully accessible to non-JS AI crawlers
**Severity:** Informational (positive finding, unchanged)
**Category:** Technical Accessibility

Re-verified with a raw `curl` fetch using a `GPTBot` User-Agent (no JS execution) on the TINS article: full article body, the "Ringkasan Cepat" summary box, headings, author byline, and three `<script type="application/ld+json">` blocks (Organization/WebSite graph, NewsArticle/Person/SpeakableSpecification, BreadcrumbList) were all present in the raw, non-rendered HTML. No regression.

**Recommendation:** None needed; maintain SSR on any future template/framework changes.
**Effort:** N/A

---

## Finding 6 — Key-takeaways block added; question-style sub-headings still absent (partially resolved)
**Severity:** Downgraded from Medium to Low-Medium
**Category:** Citability / Structural Readability

The "Ringkasan Cepat" callout is now live and verified in raw HTML on every sampled article (`saham/837`, `saham/835`, `saham/963`, `saham/962`, `saham/961`). Example (TINS article):

> "Saham PT Timah Tbk (TINS) melanjutkan penguatan setelah disebut Presiden Prabowo Subianto dalam pidato kenegaraan, ditopang laba bersih semester I/2026 yang melesat hingga 894,7% menjadi Rp2,7 triliun. Penutupan 1.000 tambang timah ilegal, lonjakan harga jual rata-rata, serta defisit pasokan timah global mendorong analis mempertahankan rekomendasi beli dengan target harga dikerek naik hingga Rp4.800."

This is a genuine self-contained, extractable answer block: it carries the core numbers (894,7%, Rp2,7 triliun, Rp4.800), named attribution (Presiden Prabowo Subianto, "analis"), and no dangling references to earlier context. It sits at roughly **55 words** — well under the 134-167 word optimal-citation-length target from the GEO framework, but this is a reasonable trade-off for a "quick takeaway" UI pattern (Perplexity/AI Overviews are known to also happily lift shorter, dense stat-bearing snippets). The `speakable` JSON-LD `cssSelector` (`h1`, `.article-summary`, `.article-content p:first-of-type`) now correctly resolves against real markup — confirmed `.article-summary` is the actual class on the summary `<p>` in production HTML, fixing what was previously a broken/non-matching selector.

Remaining gap (unchanged, explicitly out of scope this round): heading structure inside the article body is still almost entirely UI chrome. On the TINS article, the only true content sub-heading is "Ditopang Defisit Pasokan Timah Global" (declarative, not question-phrased); all other `<h2>`/`<h3>` tags are "Baca Juga", "Artikel Terkait", "Populer", "Navigasi". No FAQ schema present.

**Recommendation:**
1. (Low effort, high value) Consider lengthening the editor-curated summary field toward 100-150 words where the story supports it, to land closer to the empirically-optimal citation length while keeping the format.
2. (Medium effort, previously deferred as risky) When editorial capacity allows, convert one internal sub-heading per *new* article going forward into a question format (e.g., "Kenapa Laba TINS Melonjak 894%?") — apply only to newly-published content rather than rewriting the back catalog, to avoid the fabrication risk noted previously.
3. Consider FAQ schema as a lower-risk alternative to rewriting body headings, since FAQ blocks can be added editorially without altering the narrative prose.

**Effort:** Low (summary length tuning) / Medium (question headings, forward-looking only) / Medium (FAQ schema)

---

## Brand Mention / Entity Signal Analysis

- **Organization schema:** Now consolidated into a single canonical `@graph` block in `src/layouts/Layout.astro`, reused via `@id` across all pages (was previously duplicated/potentially conflicting per-page). Includes `knowsAbout` (6 topics: Pasar Modal Indonesia, Bursa Efek Indonesia, Analisis Saham, Berita Ekonomi, Investasi Saham, Emiten BEI), `foundingDate`, `address`, `contactPoint`, `areaServed`, `publishingPrinciples`, and `diversityPolicy` — this is a strong, well-formed entity graph.
- **`sameAs`:** Present but limited to Instagram, Twitter/X, and Telegram (`t.me/emitenhub`). **Still missing YouTube, LinkedIn, Wikipedia, and Reddit** — the exact signals flagged in the prior audit as highest-correlation for AI citation (YouTube ~0.737 correlation) remain absent.
- **YouTube:** No channel link in `sameAs` or on-page embeds found — unchanged gap, still the single biggest unaddressed brand-signal opportunity.
- **Wikipedia entity:** Not verified to exist — unchanged, still unconfirmed.
- **Reddit / LinkedIn:** No on-site links found — unchanged.

**Recommendation:** Prioritize establishing a YouTube presence (even short recap videos of major market news, embedded on-site) and add its URL to the `sameAs` array once live. Verify/pursue Wikipedia notability. Add LinkedIn company page link to `sameAs` if one exists (typically low-effort if the page already exists but isn't yet wired into schema).
**Effort:** High (YouTube channel + Wikipedia notability) / Low (LinkedIn sameAs wiring, if the page exists)

---

## Platform-Specific Considerations

- **Google AI Overviews:** Technical foundation unchanged and strong (SSR, NewsArticle schema, news sitemap, full sitemap coverage now fixed). The content-integrity issue that previously risked suppression is resolved. The new summary block and clean sitemap should modestly improve inclusion odds; still gated somewhat by lack of question-style headings for query-matching.
- **ChatGPT (OAI-SearchBot / GPTBot):** Crawler access open, SSR-accessible, llms.txt now spec-compliant and correctly link-parseable — this was a real, fixable gap that is now closed. The Ringkasan Cepat block gives ChatGPT-style engines a clean, quotable passage to lift.
- **Perplexity:** PerplexityBot allowed; dense, stat-bearing named-attribution content plays to Perplexity's citation style. The new short summary block is a good candidate for direct citation; would benefit further from the 134-167 word target being hit more often.
- **Bing Copilot:** No gaps beyond the cross-platform items above.
- Both the llms.txt fix and the sitemap fix are the kind of "silent access/parsing barrier" issues that specifically determine whether an already-strong technical foundation actually converts into citations — both being resolved this cycle is a meaningful, compounding improvement, not just incremental polish.

---

## Top 5 Highest-Impact Changes (prioritized)

1. **Establish YouTube presence and/or verify Wikipedia entity, wire into `sameAs`** — still the single largest unaddressed gap; highest empirical correlation with AI citation in the GEO framework. *Effort: High, highest long-term ROI.*
2. **Tune editor-curated summary field toward 100-150 words** where story complexity allows, to move the Ringkasan Cepat block closer to the 134-167 word optimal citation range without changing the underlying pattern. *Effort: Low.*
3. **Add FAQ schema on analysis-heavy articles** as a lower-risk alternative to rewriting body headings into question form. *Effort: Medium.*
4. **Apply question-style sub-headings to newly-published articles going forward** (not a backlog rewrite) as an editorial-workflow addition. *Effort: Medium, forward-looking only.*
5. **Add LinkedIn `sameAs` entry** if a company page exists but isn't yet linked in schema; add explicit `OAI-SearchBot` robots.txt rule and RSL 1.0 block for completeness. *Effort: Low, polish only.*

---

## Summary of Changes Since Prior Audit (2026-08-19 → 2026-09-11)

| Prior Finding | Status |
|---|---|
| Finding 1: Leaked AI-generation meta-commentary in article bodies | **RESOLVED** — verified clean on original 2 articles + 3 additional samples |
| Finding 2: robots.txt AI crawler access | Unchanged, still correct |
| Finding 3: llms.txt present but no explicit spec-compliance check | **RESOLVED** — rewritten to single-H1 + blockquote + proper markdown links, spec-compliant |
| Finding 4: Sitemap exposed disallowed admin URLs, missing article/emiten coverage | **RESOLVED** — sitemap-0.xml retired, new sitemap.xml covers 965 emiten + 770 saham URLs with zero admin leakage |
| Finding 5: SSR confirmed | Unchanged, still strong |
| Finding 6: No key-takeaways block, no question-style headings | **PARTIALLY RESOLVED** — Ringkasan Cepat block shipped and verified live with working speakable schema selector; question-style headings explicitly deferred (documented, reasonable scope call) |
| Brand signals (YouTube/Wikipedia/LinkedIn/Reddit) | Unchanged — still the top open opportunity |
