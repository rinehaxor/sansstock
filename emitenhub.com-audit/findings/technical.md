# Technical SEO Findings — emitenhub.com (Follow-up Audit)

Audit date: 2026-09-11
Type: Follow-up verification audit against prior findings (2026-08-19, see git history for previous version of this file).
Method: `claude-seo` (sitemap_discovery.py), raw curl header/HTML inspection against live production site, multiple repeated fetches to rule out cache-state flukes.
Sample: homepage `/`, article `/saham/963/btn-bbtn-...`, `/emiten/`, `/artikel/`, `/categories`, `/tags`, `/kategori/`, `/underwriters/`, `/dashboard/`, `/portal/access`, `www.emitenhub.com`, `http://emitenhub.com`, `/robots.txt`, `/sitemap-index.xml`, `/sitemap.xml` (2,440 URLs).

**Overall Technical Score: 83/100** (up from 78/100)

---

## Summary vs. Prior Audit

| Prior Issue | Status Now |
|---|---|
| Sitemap leaked `/dashboard/*`, `/portal/access/` | **FIXED** — confirmed zero dashboard/portal URLs in current `sitemap.xml` (2,440 `<loc>` entries scanned, no matches) |
| `/kategori/` → `/categories` → 404 | **PARTIALLY FIXED** — `/categories` now returns 200 (page exists), but `/kategori/` still 301-redirects to it and is **still present in the sitemap as a listed URL** (see new finding below) |
| `/underwriters/` missing canonical | **NOT VERIFIED FIXED** — still no `<link rel="canonical">` found in `/underwriters/` HTML in this pass |
| Duplicate/conflicting security headers (2x HSTS with different values) | **PARTIALLY FIXED, NEW REGRESSION** — no longer two *conflicting* HSTS values, but HSTS is now **completely missing on some routes** (see Critical finding below). Non-HSTS headers (`referrer-policy`, `x-content-type-options`, `x-frame-options`, `x-xss-protection`) are still duplicated 2x on most routes |
| `www.emitenhub.com` served 200 instead of redirecting | **FIXED** — confirmed `www.emitenhub.com/` → `301 → https://emitenhub.com/` |
| Trailing-slash vs non-trailing-slash both 200 | **STILL OPEN** — unchanged, both forms of article URL return 200, no redirect |
| IndexNow not implemented | **STILL FAIL (externally unverifiable claim)** — no key file discoverable at any of the standard locations; robots.txt has no IndexNow reference |
| `is_spa: true` tooling false positive | Not re-verified this pass (render tool call failed in this environment); raw HTML confirmed still fully SSR'd (see below) |

---

## 1. Crawlability — PASS (with one lingering issue)

- `robots.txt` is clean, single `Sitemap:` line (`https://emitenhub.com/sitemap-index.xml`), consistent `Disallow: /dashboard/`, `/portal/`, `/api/` across default, Googlebot, Bingbot, Googlebot-News groups. AI/GEO crawler allowances (GPTBot, ClaudeBot, PerplexityBot, Google-Extended, Bytespider, Amazonbot, etc.) all present and intact. References `/llms.txt` (200 OK).
- `sitemap-index.xml` returns 200, valid `sitemapindex`, references exactly 3 children: `sitemap.xml`, `news-sitemap.xml`, `image-sitemap.xml` — this matches the stated remediation (custom sitemap-index.xml.ts is sole source; no stray `@astrojs/sitemap` output like `sitemap-0.xml` was found).
- **Confirmed fix:** `sitemap.xml` (2,440 URLs) contains **zero** `/dashboard/*` or `/portal/*` entries. The robots.txt/sitemap contradiction from the prior audit is resolved.

### Finding: `/kategori/` still listed in sitemap and still redirects to `/categories` (no longer 404, but still a redirect hop that should be avoided in a sitemap)
- **Severity:** Low (downgraded from High — the previous "redirects to a 404" is fixed since `/categories` is now a real 200 page, but sitemaps should list final URLs, not redirecting ones)
- **Evidence:** `curl -I https://emitenhub.com/kategori/` → `301 Moved Permanently` → `Location: /categories` → `curl -I https://emitenhub.com/categories` → `200 OK`. `/kategori/` itself still appears to be a sitemap-listed URL from the legacy structure.
- **Recommendation:** Update the sitemap generator to emit `/categories` directly (the redirect target) rather than the legacy `/kategori/` slug, or remove `/kategori/` from the sitemap entirely now that `/categories` is canonical.

### Finding: `/tags` new index page confirmed live
- `curl -I https://emitenhub.com/tags` → `200 OK`. Matches the claimed fix (previously 404).

---

## 2. Indexability — PASS (with one unresolved gap)

- Homepage, article, `/emiten/`, `/categories`, `/tags` all serve 200 with expected `<title>`/meta description/canonical patterns based on spot checks.
- Article page JSON-LD (`Organization`, `WebSite` in a single `@graph` with stable `@id`s) confirmed present and well-formed on `/underwriters/` template too — good practice (avoids duplicate entity declarations across pages).

### Finding: `/underwriters/` still has no canonical tag (unresolved from prior audit)
- **Severity:** Medium (unchanged)
- **Evidence:** Full HTML fetch of `https://emitenhub.com/underwriters/` in this pass — no `<link rel="canonical"` found in the document. JSON-LD `Organization`/`WebSite` blocks are present and correct, but the page-level canonical tag that was flagged missing in the prior audit is still absent.
- **Recommendation:** Same as before — add a self-referencing `<link rel="canonical">` to the underwriters template.

---

## 3. Security — PASS with one CRITICAL regression

- HTTPS enforced: `http://emitenhub.com/` → `301 → https://emitenhub.com/`. Confirmed.
- CSP present and essentially unchanged from prior audit: explicit allowlist (GTM/GA, AdSense/GAM, Cloudflare Turnstile, TradingView, Facebook Connect), `object-src 'none'`, `base-uri 'self'`. Still uses `'unsafe-inline' 'unsafe-eval'` in `script-src` (ad-tech tradeoff, unchanged finding, Low severity, not re-listed as new).
- `www.emitenhub.com` → 301 → apex: **confirmed fixed.**

### Finding (CRITICAL, NEW REGRESSION): HSTS header is completely absent on the homepage (`/`) and on `/artikel/`, while present on other routes — the "single source of truth" claim does not hold site-wide
- **Severity:** Critical
- **Evidence:** Repeated fetches (cache-busted query strings, HTTP/1.1 forced, MISS/HIT/STALE cache states all tested) consistently show:
  - `https://emitenhub.com/` — **no `strict-transport-security` header at all**, in any cache state (tested 5+ times, `cf-cache-status: MISS`, `HIT`, and `STALE` all lack it).
  - `https://emitenhub.com/artikel/` — **no `strict-transport-security` header at all** (`cf-cache-status: DYNAMIC`).
  - `https://emitenhub.com/dashboard/` (302 redirect to portal) — no HSTS header on the redirect response itself.
  - By contrast, `https://emitenhub.com/emiten/`, `/categories`, `/tags`, `/kategori/`, `/portal/access`, `/underwriters/`, and the sampled article `/saham/963/...` **all** return exactly one `strict-transport-security: max-age=31536000; includeSubDomains; preload` header.
  - This means the claimed "Cloudflare edge is now the sole HSTS source" either was configured with a Transform Rule that doesn't match `/` and `/artikel/` (e.g., a path-prefix rule missing the bare root and a specific listing route), or app middleware still emits it on some routes but was actually removed (not just relocated) on others, and edge coverage is incomplete.
  - **Impact:** The homepage is the highest-traffic, most-linked, most cited URL on the domain. Serving zero HSTS on it means first-time/non-preloaded visitors to `https://emitenhub.com/` (and to `/artikel/`, a primary content hub) get no HSTS instruction from that response, undermining the entire HSTS deployment and blocking any future HSTS preload-list submission (which requires HSTS with `preload` + `includeSubDomains` on **every** response from the apex, including the root).
- **Recommendation:** Audit the Cloudflare Transform Rule / Response Header rule matching expression immediately — it is very likely scoped by a path pattern (e.g., `starts_with(http.request.uri.path, "/saham/")` or similar) that excludes `/` and `/artikel/`. Change the rule to match all paths (`http.request.uri.path matches ".*"` or simply apply at the zone/hostname level with no path filter) so HSTS is unconditionally present on every HTTPS response. Verify with a fresh curl sweep across at least: `/`, `/artikel/`, `/emiten/`, `/dashboard/`, `/portal/*`, one article URL, and a 404 page before considering this closed.

### Finding: Non-HSTS security headers (`referrer-policy`, `x-content-type-options`, `x-frame-options`, `x-xss-protection`) are still duplicated 2x on most routes (unresolved, and now visibly split from the HSTS fix)
- **Severity:** Low (downgraded from the prior "Low" — the *dangerous* part, conflicting HSTS max-age/preload values, is gone; this is now purely a hygiene/double-header issue)
- **Evidence:** `/emiten/`, `/categories`, `/tags`, `/kategori/`, `/portal/access`, and the sampled article all show `referrer-policy`, `x-content-type-options`, `x-frame-options`, and `x-xss-protection` **each appearing twice** in the response with identical values. `/` and `/artikel/` (the same two routes missing HSTS) show these headers only **once**. This strongly suggests two header-setting layers exist (app middleware + Cloudflare Transform Rule) and whichever mechanism is responsible for the duplication is the same one that's supposed to be adding HSTS but isn't hitting `/` and `/artikel/`.
- **Recommendation:** Once the HSTS path-matching gap above is fixed, this will likely also reveal itself as the same rule; consolidate to a single header-setting layer (recommend Cloudflare Transform Rules at the zone level with no path exclusions, and remove any remaining per-header duplication from `middleware.ts` for `referrer-policy`/`x-content-type-options`/`x-frame-options`/`x-xss-protection` as well, not just HSTS).

### Note: `x-xss-protection: 1; mode=block` still present
- Legacy header, ignored by all modern browsers, harmless but adds no value. Not a priority; noting for completeness since it's still being set (possibly by whichever layer is responsible for the duplication above).

---

## 4. URL Structure — PASS (one item unresolved)

- Clean, hyphenated, descriptive slugs unchanged (`/saham/963/btn-bbtn-bidik-dividen-payout-20-persen-laba-semester-i-melonjak-408`).
- `http://` → `https://` single-hop redirect, `www.` → apex single-hop redirect (new, fixed). No multi-hop redirect chains observed.
- `/kategori/` → `/categories` is a clean single-hop 301, no longer terminating in a 404.

### Finding: Trailing-slash and non-trailing-slash article URLs still both return 200 (unresolved from prior audit)
- **Severity:** Low (unchanged)
- **Evidence:** Both `.../btn-bbtn-...-408` and `.../btn-bbtn-...-408/` return `200 OK` with no redirect between them.
- **Recommendation:** Unchanged — pick one canonical trailing-slash convention and 301 the other, or accept the (low) risk given the canonical tag already disambiguates for engines.

---

## 5. Mobile-Friendliness — PASS

- `<meta name="viewport" content="width=device-width, initial-scale=1.0">` confirmed present on homepage in this pass. No `user-scalable=no` or fixed-width containers observed. Consistent with prior audit; no regression.

---

## 6. Core Web Vitals (structural, lab-only) — INFO, unchanged risk profile

- Homepage and content pages remain large HTML payloads; CSP third-party allowlist is effectively unchanged (GTM, GA, AdSense/GAM, TradingView widgets, Cloudflare Turnstile, Facebook Connect) — same long-task/INP and render-blocking risk noted previously.
- No CrUX field data available in this environment; recommend pulling actual LCP/INP/CLS from Search Console / PageSpeed Insights.
- Not independently re-measured with Playwright this pass (render tool invocation did not complete in this environment); no evidence of regression, but also no fresh confirmation. Recommend a follow-up lab pass.

---

## 7. Structured Data — INFO (unchanged, presence-only check; depth deferred to `seo-schema`)

- `Organization` + `WebSite` JSON-LD, consolidated into a single `@graph` with stable `@id` references, confirmed present on `/underwriters/` (and presumably site-wide via a shared layout partial) — good practice, unchanged from prior audit.
- Full schema validation out of scope here.

---

## 8. JavaScript Rendering — PASS (SSR confirmed, unchanged)

- Raw (curl, no JS) fetch of homepage, `/underwriters/`, `/emiten/` all return full HTML with complete JSON-LD, meta tags, and visible content server-rendered. No indication of a regression toward client-side-only rendering.
- Automated `render_page.py --mode auto` invocation did not complete in this session (environment issue, not a site issue); the manual curl evidence above is sufficient to confirm continued SSR delivery.

---

## 9. IndexNow Protocol — STILL FAIL (externally unverifiable, no discoverable artifact)

### Finding: No IndexNow key file discoverable; robots.txt has no IndexNow reference
- **Severity:** Medium (unchanged)
- **Evidence:** `https://emitenhub.com/indexnow-key.txt` → `404`. No `IndexNow:` or key-file hint anywhere in `robots.txt`. The claim that "IndexNow is wired to all publish paths" cannot be verified externally — IndexNow key files are normally hosted at the site root (e.g., `/{32-char-key}.txt`) precisely so third parties (and auditors) can verify the key is live; none was found at the conventional generic path, and no key filename was disclosed to check a specific path.
- **Recommendation:** If IndexNow was actually wired up server-side (submission calls on publish), the key file **must** still be hosted at `/{key}.txt` for the protocol to work at all — IndexNow verifies key ownership by fetching that file before accepting submissions. Its absence means either (a) the key file was never deployed (submissions will fail verification), or (b) it exists at a path not covered by this audit. Confirm the exact key filename with the engineering team and re-check; if genuinely missing, submissions are silently failing.

---

## Prioritized Issue Summary

| # | Issue | Severity | Category | Status |
|---|---|---|---|---|
| 1 | HSTS header completely absent on `/` and `/artikel/` while present elsewhere — edge rule has a path-matching gap | **Critical** | Security | **NEW / REGRESSION** |
| 2 | `/underwriters/` still missing canonical tag | Medium | Indexability | Unresolved (carried over) |
| 3 | IndexNow key file not discoverable; cannot verify protocol is functional | Medium | IndexNow | Unresolved (carried over) |
| 4 | Non-HSTS security headers duplicated 2x on most routes | Low | Security | Unresolved (carried over, narrowed) |
| 5 | `/kategori/` still in sitemap, still redirects (now to a working page, not a 404) | Low | Crawlability | Improved but not closed |
| 6 | Trailing-slash / non-trailing-slash article URLs both 200, no redirect | Low | URL Structure | Unresolved (carried over) |
| 7 | `x-xss-protection` legacy header still set | Info | Security | Unresolved (cosmetic) |

## Fixed Since Last Audit (confirmed)
- Sitemap no longer leaks `/dashboard/*` or `/portal/*` (2,440 URLs scanned, zero matches).
- Sitemap is now sourced solely from custom `sitemap-index.xml.ts`/`sitemap.xml.ts` (single `sitemapindex` → `sitemap.xml` + `news-sitemap.xml` + `image-sitemap.xml`, no stray `sitemap-0.xml`).
- `robots.txt` now declares exactly one `Sitemap:` line.
- `www.emitenhub.com` now correctly 301s to apex (was serving 200 duplicate content before).
- `/categories` and `/tags` index pages are live (200), resolving the prior 404s.
- Conflicting dual-HSTS-value issue (one with `preload`, one without) is gone — but see Critical finding #1, the fix introduced a coverage gap instead.
