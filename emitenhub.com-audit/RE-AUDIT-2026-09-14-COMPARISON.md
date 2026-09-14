# Re-Audit Comparison — emitenhub.com
Baseline: 2026-08-19 · Interim follow-up: 2026-09-11 (see `findings/*.md`) · This re-audit: 2026-09-14

## Score trajectory

| Date | Overall | Notes |
|---|---|---|
| 2026-08-19 | **64/100** | Original baseline (not 55 — Content Quality alone scored 55/100; overall was 64) |
| 2026-09-11 | not re-aggregated, but per-category: Technical 83 (was 78), GEO 78 (was 68), Content ~78 (was 55), SXO ticker-page 78 (was 23), SXO IPO-hub 75 (was 48), Schema fully resolved | Big jump, driven by the Aug critical/high fixes landing |
| 2026-09-14 | **7.4/10 ≈ 74/100** | This re-audit — slight dip vs. Sep 11 trajectory because new template-level bugs surfaced (see below) |

## ✅ Confirmed fixed since August (cross-verified Sep 11 + Sep 14)

| # | August finding | Status |
|---|---|---|
| 1 | Leaked AI-generation artifacts in article bodies (TINS/Bakrie, Critical) | **Resolved** — Sep 11 grepped 21 pages incl. both flagged articles + 5 archive articles back to ID 50, zero hits |
| 3 | Duplicate/conflicting Organization+WebSite JSON-LD | **Resolved** — Sep 11: single consolidated `@graph`, byte-identical across all page types, correct logo |
| 4 | `/dashboard/*`, `/portal/*` leaked in sitemap | **Resolved** — Sep 11: 0 hits in sitemap.xml |
| 5 | Duplicate sitemap systems (sitemap-index vs sitemap.xml) | **Resolved** — Sep 14 confirms single set, 2,455 URLs, 0 duplicates |
| 6 | `/emiten/[ticker]` canonical bug (double-slash, wrong case) + missing from sitemap | **Resolved** — Sep 11: canonical now `https://emitenhub.com/emiten/bbca`, full `/emiten/*` coverage in sitemap |
| 7 | `/kategori/` → 404 redirect chain | **Resolved** — Sep 14: `/categories/saham` → 200, all BreadcrumbList JSON-LD resolves |
| 8 | JSON-LD client-side-only (not SSR'd) | **Resolved** — Sep 11: confirmed server-rendered with JS disabled |
| 11 | No ticker/quote tool page | **Resolved** — Sep 11: SXO persona score 23→78 |
| 12 | No IPO calendar hub | **Resolved** — `/jadwal-ipo` now live, SXO score 48→75 |
| 14 | No AI-citability summary blocks | **Resolved** — "Ringkasan Cepat" block + `speakable` schema live on articles |
| 16 | No editorial/corrections policy page | **Resolved** — `/pedoman-editorial` live, explicitly names the old AI-leak defect class |
| 17 | Homepage `FinancialService` → should be `NewsMediaOrganization` | **Resolved** — Sep 11 confirmed |
| Plus (this session) | Homepage 1.1MB bloat, og:url/canonical using IP, dobel-slash canonical, trailing-slash duplication, 404 on unknown article ID, TTFB | **Resolved** — all in tonight's checks |

## 🟡 August items still open / not re-verified — carry forward

| # | Item | Status |
|---|---|---|
| 2 | Pre-publish linter to block AI meta-commentary recurring | Not verified this round — worth confirming it actually exists as tooling, not just policy prose |
| 9 | LCP `fetchpriority`/preload on `/emiten/[ticker]` | Not re-checked since Aug |
| 10 | Author verifiability (photos, real bios, `sameAs`) | **Still open** — Sep 11 content.md confirms unchanged, still generic boilerplate byline |
| — | TINS 804.7% vs 894.7% profit-growth contradiction | **Still open** — Sep 11 found the AI-leak wrapper is gone but the underlying number conflict was never reconciled. This is the one place the new editorial-policy page hasn't actually been exercised yet |
| 13 | Lazy-load ad iframes (12-20/page) | Not re-checked |
| 15 | Thin-content audit of `/tags/*` | Partially addressed (thin-tag mitigation noted in Sep 11 sitemap.md) but not fully closed |
| 19 | IndexNow implementation | Not re-checked |
| 21 | `www` → apex redirect | Not re-checked |
| 22 | YouTube presence / verified Wikipedia entity | Not re-checked, known absent as of Aug |
| — | `/tags` missing `CollectionPage`/`ItemList` schema (vs `/categories` which has it) | Open, found Sep 11 |

## 🔴 New / regressed since Sep 11 — this is what's actually holding the score at 7.4 instead of climbing further

These were **not** in the August report and mostly weren't in the Sep 11 follow-up either — they're freshly surfaced tonight:

1. **Dobel meta tags on ~1,700 article pages** (2× og:url, og:type website+article, og:title, twitter:title) — brand new, highest-impact item. Root cause pattern (two partials both rendering `<head>`) is the same class of bug as the old Organization/WebSite duplication that got fixed in schema — just recurred in plain `<meta>` tags instead of JSON-LD. Worth checking whether the same Layout.astro consolidation missed the legacy meta partial.
2. **`/page/N` pagination soft-404s to homepage** — new. `?page=N` (the surviving style) is fine; the path style needs to 404, not 301-to-home.
3. **Image-sitemap regression**: Sep 11 found it flat-out broken (HTTP 500). Now it generates, but with 499 duplicate URLs and 500 entries pointing at 404'd `/media/...` paths. Progress, but not closed.
4. **Meta descriptions now too long** (up to 973 chars) — this is the inverse of the truncation bug fixed in the Sep 8 VPS script (`561f488`, `2efc5e5`). Check whether that script's regex over-corrected or a separate generator path is writing these.
5. **`/market/` vs `/pasar/` taxonomy fragmentation** — new finding, not mentioned in any prior audit.
6. **`/tags` and `/underwriters` hub pages at 1.1MB, unpaginated** — this is literally the old homepage-1.1MB bug (fixed on homepage in Aug) reappearing on two other hub templates that apparently weren't covered by the same fix.
7. **`/emiten/ZZZZ` → 302 → `/404`** inconsistent with `/saham/xxx` → direct 404 — new inconsistency.
8. **image-sitemap `lastmod` using `Date.toString()`** instead of ISO 8601, server TZ leaking as China Standard Time — new, and the TZ detail (+8 CST vs expected Indonesia +7 WIB) suggests server clock/locale is misconfigured, not just a formatting bug — worth checking the server's actual TZ setting for anything else that's TZ-sensitive.
9. **HSTS** — Sep 14's "belum ada" is actually a narrower restatement of a **Sep 11 finding already on record**: HSTS is present correctly on most routes but is a hard regression (completely missing, not just malformed) specifically on `/` and `/artikel/` — most likely a Cloudflare Transform Rule with a path-match gap that excludes the root and that one listing route. Same root cause probably explains item 9 tonight.
10. **1 JSON-LD block with `@type: null`** — new, likely `/tags` (see the missing `CollectionPage` gap noted in Sep 11 schema.md) or a similar under-typed archive page.

## Bottom line

The August critical/high punch list is genuinely done — AI-leak content, duplicate JSON-LD, sitemap admin-leak, ticker-page/IPO-hub SXO gaps, editorial policy, all verified closed across two independent follow-ups. What's now dragging the score is a **second wave of the same two bug classes recurring in different places**: "two head-rendering paths collide" (meta tags this time, not JSON-LD) and "the homepage-bloat fix didn't propagate to sibling hub templates" (`/tags`, `/underwriters`). Both point at incomplete rollout of a fix rather than a new category of problem — worth checking whether the article template and the tag/underwriter hub template share the same base layout component the homepage fix touched, or diverged from it.
