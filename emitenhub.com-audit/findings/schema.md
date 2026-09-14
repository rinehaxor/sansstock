# Schema.org / Structured Data Audit — emitenhub.com (Follow-up)

**Audit date:** 2026-09-11
**Method:** Fetched via `render_page.py --mode never` (raw HTML, JS execution disabled) with `--json-ld-output` for bounded JSON-LD extraction, confirming schema is genuinely server-rendered and not dependent on Playwright/client JS. Pages sampled:

- Homepage — `https://emitenhub.com/`
- Article — `https://emitenhub.com/saham/837/saham-timah-tins-tancap-gas-laba-meledak-target-harga-rp4800`
- `https://emitenhub.com/jadwal-ipo`
- `https://emitenhub.com/categories`
- `https://emitenhub.com/tags`
- `https://emitenhub.com/pedoman-editorial`
- `https://emitenhub.com/underwriters/pt-bahana-sekuritas`
- `https://emitenhub.com/emiten/BBCA`

---

## Previously reported issues — verification status

### Finding 1 (prior High) — "JSON-LD injected client-side only" → **RESOLVED**
All 8 pages return valid, well-formed JSON-LD in the **raw HTML with JS execution disabled** (`--mode never`). Server-rendered `<script type="application/ld+json">` confirmed on every template sampled. This is a genuine fix, not a fetch artifact — verified via the tool's structured-data extractor which parses full raw HTML independent of any rendered DOM.

### Finding 2 (prior Critical) — "Duplicate/conflicting Organization + WebSite blocks" → **RESOLVED**
Every page now emits exactly **one** consolidated block:
```json
{
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", "@id": "https://emitenhub.com/#organization", ... "logo": {"url": "https://emitenhub.com/logo.png", ...} },
    { "@type": "WebSite", "@id": "https://emitenhub.com/#website", "publisher": {"@id": "https://emitenhub.com/#organization"},
      "potentialAction": { "@type": "SearchAction", "target": {"urlTemplate": "https://emitenhub.com/search?q={search_term_string}"} } }
  ]
}
```
Confirmed byte-identical across home, article, jadwal-ipo, categories, tags, pedoman-editorial, underwriter, and emiten pages (`size_bytes: 1811` in every sample) — single canonical `@id`-referenced graph, single `SearchAction` target, no conflicting duplicates. Logo now correctly points to `logo.png` (not the OG image) as the `Organization.logo`. Note: `Organization.image` still references `og-image.png` — that's an acceptable secondary field (distinct from `logo`), not a bug.

### Finding 3 (prior Medium) — "FinancialService self-typing on homepage" → **RESOLVED**
Homepage no longer emits a `FinancialService` block for EmitenHub itself. Only the legitimate `FinancialService` usage remains on underwriter detail pages (e.g., PT Bahana Sekuritas), which is correct/appropriate.

### Finding 4 (prior Info) — NewsArticle → **Still a pass**
Article page's `NewsArticle` block remains well-formed: headline, multi-aspect-ratio images, ISO 8601 dates, `author` (Person + credentials + `worksFor` referencing the canonical `#organization` `@id`), `publisher` (referencing same Organization), `mainEntityOfPage`, `speakable`, `articleSection`, `wordCount`, `keywords`, `isAccessibleForFree`. No changes needed.

### Finding 5 (prior Low) — Homepage single-item breadcrumb → not re-verified this pass (low priority, not blocking).

---

## New findings from this pass

### Finding N1 — Double-slash malformed URLs on some templates
**Severity:** Medium

**Evidence:** `/pedoman-editorial` and `/underwriters/pt-bahana-sekuritas` both emit URLs with a doubled path separator, e.g.:
- `WebPage.url`: `"https://emitenhub.com//pedoman-editorial"`
- `FinancialService.url`: `"https://emitenhub.com//underwriters/pt-bahana-sekuritas"`
- `BreadcrumbList` items: `"https://emitenhub.com//underwriters"`, `"https://emitenhub.com//underwriters/pt-bahana-sekuritas"`

This is a classic `baseUrl (with trailing slash) + path (with leading slash)` string-concatenation bug in those two templates specifically. `/emiten/BBCA`, `/jadwal-ipo`, `/categories`, and the article page do **not** have this bug — their URLs are clean, so the fix needs to target only the pedoman-editorial and underwriter templates (and any other templates built the same way, e.g. other `/underwriters/*` and possibly `/tags/*`/`/categories/*` detail pages not sampled here).

**Recommendation:** Normalize URL construction (strip trailing slash from base before concatenating, or use `new URL(path, base)`) so `url` and breadcrumb `item` values exactly match the canonical URL — mismatches between structured-data URLs and the actual canonical/page URL can create ambiguity for Google's entity resolution and rich-result eligibility.

---

### Finding N2 — `/jadwal-ipo`: `ItemList.numberOfItems` doesn't match actual item count
**Severity:** Medium

**Evidence:** The `CollectionPage.mainEntity` `ItemList` declares `"numberOfItems": 257` but `itemListElement` contains only **25** `ListItem` entries (confirmed via full raw HTML parse, not a tool-side truncation — `"truncated": false`).

**Recommendation:** Either paginate correctly (if this is intentionally a "latest 25" list, `numberOfItems` should equal 25, or add real pagination via `ItemList` + `@id`/`url` per page), or include all 257 items if the page content itself shows all of them. An `ItemList` where the declared count doesn't match the array length is invalid and may cause validation warnings/rich-result ineligibility for the list.

---

### Finding N3 — `/jadwal-ipo`: Questionable use of `Event` schema for IPO listing dates
**Severity:** High

**Evidence:** Each IPO in the `ItemList` is marked up as a full `schema.org/Event`:
```json
{
  "@type": "Event",
  "name": "IPO PT Super Bank Indonesia Tbk (SUPA)",
  "startDate": "2025-12-17T00:00:00.000Z",
  "eventAttendanceMode": "https://schema.org/OnlineEventAttendanceMode",
  "eventStatus": "https://schema.org/EventScheduled",
  "location": { "@type": "VirtualLocation", "url": "https://www.idx.co.id" },
  "organizer": { "@type": "Organization", "name": "PT Mandiri Sekuritas" }
}
```
An IPO listing date is not an "event" in the schema.org/Google sense — there is nothing to attend, register for, or join online; `location.VirtualLocation.url` points at the general IDX homepage, not an actual attendance mechanism. Google's structured-data guidelines explicitly warn against marking up non-events as `Event` (this falls under the same spirit as the "don't mark up content that isn't visible/actionable to users" and event-spam guidance) — using `Event` here risks a Search Console structured-data warning or the markup simply being ignored/devalued rather than gaining any Event rich-result treatment, since there's no genuine attendance action.

**Recommendation:** Drop the `Event` typing for IPO listing entries. Keep the `ItemList`/`CollectionPage` markup (which is legitimate — it's a real content index), but represent each IPO as a plain `ListItem` linking to the `/emiten/{ticker}` page, or type the nested item as a `FinancialProduct`/`Corporation`-style entity (consistent with the `Corporation` type already used on `/emiten/[ticker]` pages) rather than `Event`. Reserve `Event` markup for genuine investor events (e.g., public expose/RUPS, earnings calls) if those exist elsewhere on the site.

---

### Finding N4 — `/tags` index page missing `CollectionPage`/`ItemList` block present on `/categories`
**Severity:** Low

**Evidence:** `/categories` emits 3 JSON-LD blocks (Org/WebSite graph, `BreadcrumbList`, `CollectionPage` with `ItemList` of 10 categories). `/tags` emits only 2 blocks (Org/WebSite graph, `BreadcrumbList`) — no `CollectionPage`/`ItemList` describing the tag index itself, despite being structurally the same type of archive page.

**Recommendation:** Add the same `CollectionPage` + `ItemList` pattern used on `/categories` to `/tags` for consistency (helps Google understand the page as a genuine index/collection page). Given `/tags` reportedly has ~2,260 tag entries, consider capping `itemListElement` to a reasonable sample (with correct `numberOfItems` matching whatever is actually listed on the page — see Finding N2 for why mismatches matter) rather than emitting all 2,260.

---

### Finding N5 — `/emiten/[ticker]`: `Corporation.name` set to ticker symbol, not company name
**Severity:** Low

**Evidence:** On `/emiten/BBCA`, `Corporation.name` is `"BBCA"` (identical to `tickerSymbol`), rather than the actual legal/registered company name (e.g., "PT Bank Central Asia Tbk").

**Recommendation:** Set `name` to the full company name and keep `tickerSymbol` as the separate ticker field — this is what `Corporation`/`Organization` `name` is meant to convey, and duplicating the ticker into `name` weakens entity clarity for Google's Knowledge Graph resolution. Note: `Corporation` itself has no dedicated Google rich-result treatment — this markup is for entity/Knowledge Graph value only, not SERP features, so it's a lower-priority polish item.

---

## Explicitly not recommended (per current Google guidance — unchanged from prior audit)
- **FAQPage**: No Google SERP benefit (retired May 7, 2026). Not observed added anywhere in this pass — good.
- **HowTo**: Not present, not recommended (rich results removed Sept 2023).
- **SpecialAnnouncement**: Not present, not recommended (deprecated July 31, 2025).

---

## Summary of Priorities
1. **High** — Remove/replace `Event` typing on `/jadwal-ipo` IPO entries; not genuine events, risks structured-data spam flags (Finding N3).
2. **Medium** — Fix double-slash URL bug on `/pedoman-editorial` and `/underwriters/*` templates (Finding N1).
3. **Medium** — Fix `ItemList.numberOfItems` mismatch on `/jadwal-ipo` (Finding N2).
4. **Low** — Add `CollectionPage`/`ItemList` to `/tags` for parity with `/categories` (Finding N4); use full company name instead of ticker for `Corporation.name` (Finding N5).
5. **Confirmed resolved** — Client-side-only injection (now server-rendered everywhere sampled), duplicate/conflicting Organization+WebSite blocks (now one canonical `@graph`, reused via `@id`), wrong logo reference, homepage `FinancialService` self-typing. NewsArticle implementation remains strong.
