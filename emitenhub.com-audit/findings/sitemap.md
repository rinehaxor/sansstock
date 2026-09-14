# Sitemap Architecture Findings — emitenhub.com (Follow-up Audit)

Audit date: 2026-09-11
Type: Follow-up to 2026-08-19 audit. Prior findings file has been fully overwritten with this fresh audit.

## Discovery

`robots.txt` declares a single authoritative sitemap:

```
Sitemap: https://emitenhub.com/sitemap-index.xml
```

`sitemap-index.xml` (HTTP 200, valid `sitemapindex` XML) references exactly three children, each with a fresh `lastmod` (`2026-09-11T02:20:19.600Z`):

- `https://emitenhub.com/sitemap.xml` — HTTP 200, valid `urlset`, 2,440 `<loc>` entries (2,438 unique)
- `https://emitenhub.com/news-sitemap.xml` — HTTP 200, valid `urlset` w/ `news:` namespace, 13 entries
- `https://emitenhub.com/image-sitemap.xml` — **HTTP 500**, serves an HTML error page, not XML (see Finding 1)

The old `@astrojs/sitemap` output (`sitemap-0.xml`) is gone; `sitemap_index.xml` (underscore) and `wp-sitemap.xml` both 404 as expected. No competing sitemap system was found.

---

## Prior Findings — Verification Status

| # | Prior finding (2026-08-19) | Verified status now |
|---|---|---|
| 1 | Duplicate/conflicting sitemap systems (`sitemap-index.xml`/`sitemap-0.xml` vs `sitemap.xml`) | **RESOLVED.** `@astrojs/sitemap` fully removed; single custom DB-driven system is sole source, correctly indexed via `sitemap-index.xml`. |
| 2 | `/dashboard/*`, `/portal/*` admin URLs in `sitemap-0.xml` | **RESOLVED.** Zero `dashboard`, `portal`, or `/api/` matches anywhere in `sitemap.xml` (grep across full file = 0 hits). `robots.txt` still correctly disallows all three paths for all UAs. |
| 3 | `/emiten/[ticker]` pages entirely orphaned from sitemap | **RESOLVED.** 966 `/emiten/*` URLs now present in `sitemap.xml` (e.g. `/emiten/aadi`, `/emiten/bbca`), all lowercase, no case-duplicate collisions found. |
| 4 | Malformed canonical (`https://emitenhub.com//emiten/BBCA` — double slash + uppercase) | **RESOLVED.** Live-fetched `https://emitenhub.com/emiten/bbca` now returns `<link rel="canonical" href="https://emitenhub.com/emiten/bbca">` — single slash, lowercase, exact match to sitemap URL and served path. Page is `index, follow`. |
| 5 | Broken `/kategori` entry (301 → `/categories` → previously 404) | **RESOLVED.** `/kategori` still 301-redirects to `/categories`, and `/categories` itself now returns HTTP 200 (previously 404 downstream). `/categories` is also included in the sitemap (11 URLs under `/categories/*`). No `/kategori` URLs appear in the sitemap (correct — only the live 200 target should be listed, and it is). |
| 6 | `priority`/`changefreq` present (Info, deprecated by Google) | **STILL PRESENT**, unchanged. All 2,440 `<url>` entries in `sitemap.xml` carry both tags. Not urgent, optional cleanup as before. |
| 7 | Static-page `lastmod` batch-stamped at generation time | Not re-verified in depth this round; lower priority than new findings below. |
| 8 | 2,260 `/tags/*` pages — thin/doorway content risk at scale | **LARGELY RESOLVED.** Sitemap now contains only 442 `/tags/*` URLs (down from 2,260, a 447→~5.6x reduction). Spot-checked `/tags/29metals` (excluded from sitemap) — it is live (HTTP 200) but correctly serves `<meta name="robots" content="noindex, follow">`, confirming the <3-article exclusion + on-page noindex is implemented and working as described. Site still links out to ~2,133 additional thin tag pages that are correctly noindexed and excluded from the sitemap (this is the intended mitigation pattern, not a bug). |

---

## New Findings

### Finding A — `image-sitemap.xml` returns HTTP 500 / serves HTML error page (Critical)

**Check:** Sitemap file validity (HTTP status + XML well-formedness)
**Status:** FAIL

`image-sitemap.xml` is declared as a child of the authoritative `sitemap-index.xml` but returns:

```
HTTP/1.1 500 Internal Server Error
Content-Type: text/html
```

The response body is the site's generic 500 error page (`<title>500 - Server Error | EmitenHub</title>`), not XML. This is broken regardless of `User-Agent` (tested default curl UA and a browser UA — both 500).

Impact: Google will fail to fetch this sitemap on every crawl attempt. At minimum this wastes crawl budget and will generate persistent errors in Google Search Console's Sitemaps report; if Google treats a broken child sitemap as a signal of poor site maintenance it can also soften trust in the sibling sitemaps in the same index. Since the index references only 3 files and one is fully broken, roughly a third of the declared sitemap surface is currently non-functional.

**Recommendation:** Fix the underlying server error in `src/pages/image-sitemap.xml.ts` (or equivalent route) immediately — likely a query/data-mapping bug given it 500s unconditionally. Until fixed, consider removing the `image-sitemap.xml` entry from `sitemap-index.xml` to avoid Google logging fetch failures against a "live" index.

---

### Finding B — Duplicate URLs in `sitemap.xml` (Medium)

**Check:** URL uniqueness
**Status:** FAIL (minor scope)

`sitemap.xml` has 2,440 `<url>` entries but only 2,438 unique `<loc>` values. Two underwriter URLs each appear twice, with different `<lastmod>` timestamps (seconds apart), suggesting a duplicate/near-duplicate DB row rather than a template bug:

```
https://emitenhub.com/underwriters/pt-korea-investment-and-sekuritas-indonesia
  lastmod 2025-11-16T04:54:07.324Z  AND  2025-11-16T04:54:07.171Z
https://emitenhub.com/underwriters/pt-surya-fajar-sekuritas
  lastmod 2025-11-16T04:54:01.803Z  AND  2025-11-16T04:54:10.889Z
```

Low impact at 2 URLs, but worth a quick DB dedupe check (likely two `underwriters` rows with the same slug, or a `DISTINCT` missing in the sitemap generation query) since it could compound as more underwriters are added.

**Recommendation:** De-duplicate the underlying `underwriters` query/table by slug before generating `sitemap.xml`.

---

### Finding C — `news-sitemap.xml` freshness window (Low / Informational)

**Check:** Google News 48-hour freshness recommendation
**Status:** MOSTLY PASS, borderline on oldest entry

13 entries, well under the 1,000-URL cap, all with valid namespaced `news:publication`, `news:language`, `news:publication_date`, `news:title`. Publish dates range from `2026-09-09T03:05:21.498Z` to `2026-09-10T07:12:02.463Z`, checked against audit time `2026-09-11T02:21Z` — the oldest entry (`FOLK...`) is ~47 hours old, right at the edge of Google's recommended 48-hour news-sitemap freshness window. Not a violation (Google's guidance is a soft recommendation, not a hard cap), but worth confirming the generation job prunes on a rolling 48h basis rather than a fixed "last N articles" count, so older items don't linger past the window on slow-news days.

---

## Quality Gate Check — Tag Pages (Location-page-analogous programmatic content)

- Sitemap-listed `/tags/*`: 442 pages (down from 2,260)
- Site-linked but sitemap-excluded (noindexed) `/tags/*`: ~2,133 pages, confirmed noindex on spot-check
- **Status:** Below the 30-page warning threshold is moot here since these are topical/glossary-style tag pages rather than geo-doorway pages, but the site correctly self-applied a stricter mitigation (< 3 articles → noindex + sitemap exclusion) than the generic 30/50-page location-page gate requires. No further action needed unless the remaining 442 sitemap-listed tags are later found to also be thin (not tested individually this round — recommend a content-depth sample check next audit).

---

## Summary Table

| # | Finding | Severity | Status |
|---|---|---|---|
| Prior-1 | Duplicate sitemap systems | Critical | RESOLVED |
| Prior-2 | Admin `/dashboard/*`, `/portal/*` in sitemap | Critical | RESOLVED |
| Prior-3 | `/emiten/[ticker]` orphaned from sitemap | High | RESOLVED |
| Prior-4 | Malformed canonical on `/emiten/[ticker]` | High | RESOLVED |
| Prior-5 | Broken `/kategori` → `/categories` (404) | High | RESOLVED |
| Prior-6 | `priority`/`changefreq` tags present | Info | Still present, unchanged |
| Prior-8 | 2,260 thin `/tags/*` pages | Medium | LARGELY RESOLVED (442 remain, rest correctly noindexed) |
| A | `image-sitemap.xml` returns HTTP 500 | Critical | **NEW — FAIL** |
| B | 2 duplicate URLs in `sitemap.xml` (underwriters) | Medium | **NEW — FAIL** |
| C | `news-sitemap.xml` oldest entry near 48h freshness edge | Low | Informational |

**Overall:** Major architectural improvements confirmed and verified live — single sitemap system, no admin leaks, full `/emiten/*` coverage with fixed canonicals, working `/categories` and `/jadwal-ipo`, and an effective thin-tag mitigation. The one blocking issue for this round is the broken `image-sitemap.xml` (HTTP 500), which should be fixed or temporarily de-listed from `sitemap-index.xml` before next crawl.
