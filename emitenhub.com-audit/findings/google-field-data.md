# Google Field Data Findings — emitenhub.com

Data source: Google APIs (field/production data), Tier 1 (API key + service account).
GA4 not configured — skipped. Pulled 2026-09-11.

Credential tier confirmed via `google_auth.py --check`: PSI, CrUX, CrUX History, GSC
(service account `emitenhub@gen-lang-client-0663585070.iam.gserviceaccount.com`), URL
Inspection, and Indexing API are all live. GA4 unavailable (no `ga4_property_id` set).

## 1. Core Web Vitals — CrUX field data

### Origin-level (CrUX History API, 25 rolling 28-day windows, most recent ending 2026-09-05)

Point-in-time CrUX lookup (via `pagespeed_check.py`) returned "No CrUX data for this
origin" — likely a transient eligibility gap in that specific endpoint/snapshot — but the
**CrUX History API** returned 19 valid historical windows with real Chrome field data, so
origin-level CWV is not blind. Most recent complete window (2026-08-09 to 2026-09-05):

| Metric | Latest p75 | Good % | Needs Improvement % | Poor % | Rating | Trend (19 pts) |
|---|---|---|---|---|---|---|
| LCP | 1,416 ms | 90.0% | 6.5% | 3.4% | Good | Improving (-14.6%, 1525ms -> 1302ms avg) |
| CLS | 0.15 | 70.4% | 11.5% | 18.1% | Needs Improvement (borderline) | Improving (-57.1%, 0.193 -> 0.083 avg) |
| INP | 101 ms | 91.2% | 6.7% | 2.0% | Good | Insufficient trend data (only 5 windows populated) |
| FCP | 1,289 ms | 85.9% | 7.7% | 6.5% | Good | Improving (-21.1%) |
| TTFB | 637 ms | 83.0% | 13.7% | 3.3% | Good | Stable |

CLS is the one metric worth flagging: latest p75 (0.15) sits in the "Needs Improvement"
band even though the trend is sharply improving and the good-URL percentage (70.4%) is
reasonable — roughly 18% of real-user page loads still see poor CLS (>0.25). Given the
strong downward trend, this looks like a recently-shipped layout-shift fix still working
through the 28-day rolling window rather than a live regression.

### URL-level CrUX (homepage template pages)

- `/emiten/bbca` — CrUX History: **no data** ("Insufficient Chrome traffic volume for
  eligibility"). Expected/factual — individual stock-quote pages don't get enough Chrome
  users to populate CrUX, and (see §3) this URL is also not indexed by Google at all, so
  there is no organic traffic to generate CrUX samples in the first place.
- `/jadwal-ipo` — CrUX History: **no data**, same reason. Also unindexed (§3).
- No independent article URL was CrUX-eligible either (expected at this traffic level);
  origin-level data is the only reliable CWV signal until article/template traffic grows.

### Lab data (PSI, mobile, homepage) — supplementary, not field data

Performance score **53/100** (mobile) vs SEO 100, Accessibility 95, Best Practices 92.
Lab LCP 4.1s and CLS 0.343 in the synthetic run are considerably worse than the real-user
CrUX p75 (1,416ms / 0.15), which is normal for lab-vs-field variance but the field CLS
trend + this lab result both point at the same underlying issue (layout shift) as the
one area to keep watching.

## 2. Search Console — Search Analytics (28 days: 2026-08-14 to 2026-09-08)

Site-wide totals (dimensionless aggregate, `totals_complete: true` — safe to quote):
**31 clicks, 832 impressions, 3.73% CTR, avg. position 23.4.**

Query+page row-level data returned 182 rows, summing to only 333 impressions / 7 clicks —
the gap (~60% of impressions, ~77% of clicks) is anonymized low-volume traffic that GSC
does not expose at the row level; only the totals above should be treated as the true
site total, per standard GSC behavior.

### Quick-win detection (position 4–10, all impression levels)

22 query+page combinations rank in positions 4–10, but nearly all are single/low-digit
impression counts on ultra-long-tail or literal negative-operator queries (e.g. `"ca-edc"
-site:reddit.com -site:twitter.com...`), which look like automated rank-tracking-tool
queries rather than real user searches. There is no genuine high-impression quick-win
(no row with double-digit impressions in the 4–10 band and a clear intent match) in this
28-day window — the ones with the most impressions are:
- `track record underwriter ad` → `/underwriters` (13 impr, pos 9.2, 0 clicks)
- `dua delapan resources pemilik` → `/market/137/arif-kurniawan-perdagangan-nikel-indonesia` (10 impr, pos 7.1, 0 clicks) — see mismatch note below
- `track record underwriter` → `/underwriters` (8 impr, pos 5.4, 2 clicks, 25% CTR — already converting well)

### Impressions by page template (row-level sum, 333 total)

| Template | Impressions | Clicks | Distinct pages |
|---|---|---|---|
| `/saham/*` (article) | 97 | 3 | 57 |
| `/` (homepage) | 84 | 0 | 1 |
| `/underwriters` | 40 | 2 | 8 |
| `/tags/*` | 39 | 0 | 28 |
| `/market/*` (article) | 34 | 2 | 5 |
| `/categories/*` | 13 | 0 | 6 |
| Legal/about pages | ~20 | 0 | 5 |

**Notable gap: zero `/emiten/*` rows anywhere in the 182-row dataset.** The per-ticker
stock-quote template (e.g. `/emiten/bbca`) — likely one of the largest page groups on the
site — generated no measurable impressions in Search over the last 28 days. This lines up
with the URL Inspection result in §3: sampled `/emiten/` URLs are not indexed at all, so
this is a template-wide indexation gap, not a low-competitiveness issue.

### Content-relevance mismatches (real pattern, not noise)

Several article URLs are ranking for queries that don't match their actual topic —
suggests either thin/reused boilerplate content, over-broad internal linking anchor text,
or entity confusion in the article body:
- Query **"minna padi investama sekuritas"** (a specific securities firm) surfaces two
  unrelated articles: one about AADI's Q1 2026 earnings and one about Savitra Visi's
  pivot into hospital/cardiac-care business — neither mentions Minna Padi meaningfully.
- Query **"dua delapan resources pemilik"** (ownership of PT Dua Delapan Resources)
  surfaces an article about nickel trading (Arif Kurniawan), not a Dua Delapan Resources
  profile.
- Query **"pt bakrie & brothers tbk analyst price target disagreement"** surfaces an
  Oxala Energy / natural-gas acquisition article with no Bakrie & Brothers connection.
This is consistent with generic financial boilerplate/disclaimer text or a "related
issuers" block being crawled/indexed as if it were the article's core topic — worth a
content-audit follow-up on the `/saham/*` and `/market/*` templates.

## 3. Sitemap status (GSC Sitemaps API)

| Sitemap | Last submitted | Errors | Warnings | Submitted URLs |
|---|---|---|---|---|
| `/sitemap.xml` | 2026-01-12 | 0 | 0 | 722 (web) |
| `/image-sitemap.xml` | 2026-01-06 | **1** | 0 | 225 web + 225 image |
| `/news-sitemap.xml` | 2026-01-06 | 0 | 0 | 18 (web + news) |

- `/image-sitemap.xml` has **1 error** flagged by GSC — needs investigation (likely one
  malformed `<image:image>` entry or a broken image URL); not identified further without
  fetching the sitemap contents directly.
- **None of the sitemaps have been resubmitted since early January 2026** (over 8 months
  ago as of this audit). Google will still recrawl on its own schedule, but a stale
  `lastmod`/resubmission means new content (including any new `/emiten/*` pages) may not
  be getting a discovery signal refresh.
- The Sitemaps API only reports *submitted* counts, not *indexed* counts — see URL
  Inspection below for the actual indexation truth.

## 4. URL Inspection — real indexation status (not just crawlability)

| URL | Coverage state | Verdict | Robots | Last crawl |
|---|---|---|---|---|
| `https://emitenhub.com/` | Submitted and indexed | PASS | Allowed | 2026-09-09 |
| `https://emitenhub.com/saham/863/oxala-energy-pipa-lanjutkan-akuisisi-perusahaan-gas-alam` (article) | Submitted and indexed | PASS | Allowed | 2026-08-26 |
| `https://emitenhub.com/emiten/bbca` | **URL is unknown to Google** | NEUTRAL | Unspecified (never crawled) | never |
| `https://emitenhub.com/jadwal-ipo` | **URL is unknown to Google** | NEUTRAL | Unspecified (never crawled) | never |
| `https://emitenhub.com/categories` | **URL is unknown to Google** | NEUTRAL | Unspecified (never crawled) | never |

**This is the most actionable finding in this pull.** Three of five sampled URLs — the
per-ticker stock-quote page (`/emiten/bbca`), the IPO calendar (`/jadwal-ipo`), and the
categories index (`/categories`) — have literally never been discovered by Googlebot
("URL is unknown to Google"), not merely deprioritized or excluded after crawling. Only
the homepage and a `/saham/*` article were confirmed indexed. Combined with the zero
`/emiten/*` impressions in §2 and the stale sitemap resubmission dates in §3, the evidence
converges on the same root cause: **discovery, not quality, is the blocker** for these
templates. Likely causes to check next: are `/emiten/*`, `/jadwal-ipo`, and `/categories`
present in `/sitemap.xml` at all; is internal linking to them sufficient (e.g. from
homepage/nav) for Googlebot to find them by crawl; and whether `robots.txt` or a
noindex/canonical tag inadvertently excludes the `/emiten/` path template-wide.

## Data freshness notes
- CrUX / CrUX History: 28-day rolling real-user field data, refreshed daily by Google.
- GSC Search Analytics / Sitemaps / URL Inspection: 2–3 day reporting lag; pulled 2026-09-11
  covering 2026-08-14 to 2026-09-08.
- PSI lab data: on-demand synthetic run at pull time, not field data — included only as
  supplementary context for the CLS trend.
- GA4: not configured, no data pulled this session.
