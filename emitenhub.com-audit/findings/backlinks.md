# Backlink Profile Findings — emitenhub.com (Follow-up Audit)

Audit date: 2026-09-11
Type: First-ever backlink audit for this domain (no prior backlink findings exist to compare against).
Access tier: **Tier 0** (Common Crawl + local verification crawler only). No Moz API key or Bing Webmaster API key is configured for this environment — `backlinks_auth.py --check` confirms `moz.available: false` and `bing.available: false`. No paid DataForSEO extension is installed either.

---

## Data Collected

### Common Crawl Web Graph (domain-level)
Source: Common Crawl Web Graph, release `cc-main-2026-jan-feb-mar` (source: https://commoncrawl.org/web-graphs). Freshness: quarterly release, live-queried (not cached).

| Metric | Value | Confidence |
|---|---|---|
| In crawl | Yes | 0.50 |
| In PageRank rankings | **No** | 0.50 |
| PageRank | null | — |
| PageRank rank | null | — |
| Harmonic centrality | null | — |
| Harmonic centrality rank | null | — |
| Referring domain count | Not provided by this source | — |

Common Crawl's raw domain-domain graph **confirms emitenhub.com has been crawled and has at least one inbound edge recorded**, but the site falls **below the threshold Common Crawl uses to compute/publish PageRank and harmonic-centrality rankings** — this is typical for smaller or newer domains and does not by itself indicate a healthy or unhealthy backlink profile, only that CC's own scored-domain list doesn't include it yet.

### Moz API — not available
No `MOZ_API_KEY` configured. No DA/PA, spam score, referring-domain count, anchor text, or top-pages data could be retrieved.

### Bing Webmaster API — not available
No `BING_WEBMASTER_API_KEY` configured. No inbound-link data available (also would only apply to a Bing-verified property, not a third party).

### Verification crawler
Not run this cycle — no known/candidate backlink URLs were supplied to check. `verify_backlinks.py` is available and should be used once specific referring URLs are identified (e.g., from manual link building, PR mentions, or a future Moz/DataForSEO pull).

### DataForSEO (Tier 3) — not available
No MCP tools detected for DataForSEO in this environment.

---

## Backlink Health Score

**INSUFFICIENT DATA — no numeric score produced.**

Per the confidence-weighted scoring model, only 1 of 7 factors (domain-level crawl/ranking presence, which isn't even one of the 7 scored factors directly) has any data. None of the actual scored factors — referring domain count, domain quality distribution, anchor text naturalness, toxic link ratio, link velocity, follow/nofollow ratio, geographic relevance — have a data source at Tier 0. Producing a numeric score here would be misleading.

| Factor | Weight | Status |
|---|---|---|
| Referring domain count | 20% | No source (needs Moz/DataForSEO) |
| Domain quality distribution | 20% | No source |
| Anchor text naturalness | 15% | No source |
| Toxic link ratio | 20% | No source |
| Link velocity trend | 10% | No source (DataForSEO only) |
| Follow/nofollow ratio | 5% | No source |
| Geographic relevance | 10% | No source |

---

## Recommendations (Priority order)

1. **High** — Obtain a free Moz API key (2,500 rows/month, https://moz.com/products/api) to unlock DA/PA, referring domains, anchor text, and spam score — this alone raises the audit to Tier 1 and unlocks a real health score.
2. **Medium** — Register emitenhub.com with Bing Webmaster Tools to get inbound-link data (Tier 2), useful as a second, independent cross-check against Moz.
3. **Medium** — Once any known backlinks are identified (guest posts, directory listings, press mentions), run `verify_backlinks.py` against them to confirm live status, anchor text, and follow/nofollow attribute directly from the source page.
4. **Low** — Consider the DataForSEO extension (`./extensions/dataforseo/install.sh`) for the highest-fidelity data (confidence 1.00) if backlink health becomes a priority workstream, since it's the only source for link velocity and precise toxic-link scoring.
5. **Info** — Re-run the Common Crawl check after future crawls; being outside the PageRank-ranked set is common for smaller sites and not itself an actionable problem, but re-checking each quarter will show whether inbound link signal is growing.

---

## Data Source Summary

| Source | Status | Confidence |
|---|---|---|
| Common Crawl (domain-level) | Retrieved | 0.50 |
| Moz API | Not configured | — |
| Bing Webmaster API | Not configured | — |
| DataForSEO | Not available | — |
| Local verification crawler | Available, not run (no candidate links) | 0.95 (when run) |

**Bottom line:** This audit establishes only a baseline crawl-presence data point. A meaningful backlink health score requires at minimum a Moz API key (Tier 1).
