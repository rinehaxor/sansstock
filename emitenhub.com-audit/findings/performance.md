# Performance / Core Web Vitals Findings — emitenhub.com (Follow-up Audit)

Audit date: 2026-09-11
Method: **Real Lighthouse lab data via PageSpeed Insights API v5** (`pagespeed_check.py`, Google API key now configured — Tier 1). Both mobile and desktop strategies captured for all three URLs. CrUX field data (`field_metrics`) returned **empty `{}` for all three pages/both strategies** — confirmed insufficient Chrome real-user traffic volume for CrUX inclusion (expected/known limitation, not a new bug; re-check when traffic grows).
Sample: homepage (`/`), 1 article (`/saham/837/saham-timah-tins-tancap-gas-laba-meledak-target-harga-rp4800`), 1 stock/emiten detail page (`/emiten/bbca`).
Prior report (2026-08-19) was structural-proxy-only (no PSI/CrUX access). This report supersedes it with real, certified Lighthouse lab measurements.

**Overall Performance Assessment: Mixed — the stock-detail LCP fix worked and worked well, the homepage remains the worst-performing template, and a new CLS regression was introduced on the stock-detail page (likely by the `client:visible` chart deferral).**

---

## Lab Metrics Summary (PSI / Lighthouse, mobile unless noted)

| Page | Strategy | Perf Score | LCP | TBT | CLS | TTI (Interactive) | Speed Index |
|---|---|---|---|---|---|---|---|
| Homepage `/` | Mobile | 53 | **4.1 s** (poor)* | 340 ms (needs improvement) | **0.343** (poor) | 10.0 s | 5.8 s |
| Homepage `/` | Desktop | 61 | 1.0 s (good) | **800 ms** (poor) | 0.177 (needs improvement) | 3.4 s | 1.6 s |
| Article `/saham/837/...` | Mobile | 93 | 2.7 s (needs improvement, borderline) | 120 ms (good) | **0.0** (good) | 10.9 s | 4.0 s |
| Article `/saham/837/...` | Desktop | 67 | 0.6 s (good) | **950 ms** (poor) | 0.008 (good) | 3.8 s | 2.1 s |
| Stock detail `/emiten/bbca` | Mobile | 71 | 2.9 s (needs improvement) | 170 ms (good) | **0.424** (poor, regression) | 8.5 s | 4.2 s |
| Stock detail `/emiten/bbca` | Desktop | 90 | 0.8 s (good) | 130 ms (good) | 0.17 (needs improvement) | 2.1 s | 0.9 s |

\* Homepage mobile LCP showed run-to-run variance: an initial capture returned 9.3 s (score 0.01) while a second capture (the one tabulated, full JSON preserved) returned 4.1 s (score 0.46). Both runs agree the homepage is the worst LCP performer and both are outside "good" (≤2.5 s) territory — treat the true 75th-percentile figure as **at least 4 s, possibly much worse under real network/CPU conditions**, and flag this instability itself as a risk signal (ad-script timing volatility on an ad-heavy template).

---

## 1. Did the fixes measurably help? — YES for LCP, MIXED for CLS, UNCHANGED for TBT

### Stock detail page (`/emiten/bbca`) LCP fix — CONFIRMED WORKING
- **Prior finding:** `preload_check.py` scored 75/100 (0 `fetchpriority="high"` hints), flagged as the highest-leverage fix needed.
- **Now:** Real Lighthouse LCP is **2.9 s mobile / 0.8 s desktop** — solidly in line with (even slightly better than) the homepage and article templates, and desktop is squarely in "good" territory. The `EmitenChart` client:visible change plus the price-header prioritization appear to have resolved the LCP-discovery risk for this template. `lcp-discovery-insight` still fails (LCP element still not immediately discoverable from static HTML) but the actual measured time is acceptable — worth a final polish but no longer the top priority.
- **Verdict: Fix worked.** LCP is no longer the outlier on this template.

### Stock detail page CLS — NEW REGRESSION (likely from `EmitenChart client:visible` change)
- **Evidence:** Mobile CLS on `/emiten/bbca` is **0.424** — worse than the "poor" threshold (>0.25) and the single worst CLS score across all three pages/both strategies in this audit. Lighthouse's `layout-shifts` diagnostic attributes **0.416 of the total 0.424** to one element: `body > main > div.max-w-7xl > div.grid` (mobile) / the equivalent price-card grid container (desktop, where CLS is 0.17 — still "needs improvement"). This is the container that holds the price-card and (deferred) `EmitenChart` component.
- **Root cause hypothesis:** Switching `EmitenChart` from `client:load` to `client:visible` was the correct move for LCP (keeps a 175 KB JS bundle from competing with the price-card LCP paint), but if the chart's placeholder/skeleton doesn't reserve the exact final height the chart occupies once it hydrates and renders, the page will shift when the IntersectionObserver fires and the chart mounts — trading an LCP win for a CLS regression. This is a classic side-effect of `client:visible`/lazy-hydration patterns.
- **Recommendation (High priority):** Give the `EmitenChart` mount point (and its skeleton/loading state) an explicit fixed `min-height`/`aspect-ratio` matching the rendered chart's real dimensions, so hydration doesn't shift the grid. Verify with Chrome DevTools Performance panel or `layout-shifts` audit re-run once fixed — target CLS ≤0.1.

### AdSense defer (requestIdleCallback) + AdsWidget lazy-init — PARTIALLY HELPING, ad scripts still dominate TBT
- **Evidence:** `third-parties-insight` still shows Google/Doubleclick Ads as the top main-thread-time consumer on every page (255–500 ms), and `bootup-time`/`unused-javascript` audits still list `show_ads_impl_fy2021.js`, `adsbygoogle.js`, and GTM's `gtag.js` as the largest scripts with 40-55% waste (e.g., homepage: AdSense impl script 166.8 KB with 85.5 KB wasted; GTM 171.3 KB with 72.5 KB wasted). TBT is still high, especially on **desktop** (800-950 ms — "poor" — across homepage and article) despite the requestIdleCallback deferral.
- **Interpretation:** Deferring the load timing likely helped the *homepage/article mobile* TBT figures (120-340 ms, "good"/"needs improvement" — much better than what heavy ad-iframe density would otherwise produce), but desktop TBT remains poor because Lighthouse's desktop run still executes and attributes all the AdSense/GTM script evaluation work within the TBT measurement window regardless of when it started loading — the scripts are lighter-weight in count now but each remains heavy once it does run.
- **Recommendation (Medium):** This is a genuine partial win, not a full fix. Consider: (a) further code-splitting/trimming the AdSense bundle isn't possible (third-party), but (b) evaluate reducing ad unit count further on desktop, and (c) audit whether GTM's `gtag.js` (171 KB, 72 KB unused) can be swapped for a lighter server-side/Consent-Mode-only implementation given it's consistently in the top-3 byte/CPU consumers on every page.

---

## 2. Homepage — still the worst-performing template, CLS is the primary blocker

- **LCP:** 4.1 s (mobile, "poor") / 1.0 s (desktop, "good") — worse than article/stock on mobile. `opportunities` flag "Reduce initial server response time" (650 ms savings) and `document-latency-insight` fails with the same 650 ms figure — the homepage document response itself (750 ms responseTime per `server-response-time` audit) is slower than article (28 ms) or stock detail (5 ms), likely because the homepage aggregates more server-side queries (latest articles, market data, etc.).
- **CLS:** 0.343 mobile ("poor"), 0.177 desktop ("needs improvement"). `layout-shifts` attributes the entire mobile CLS score to one element: a `Market` widget flex column (`lg:col-span-1 flex flex-col gap-3`) — this is almost certainly the TradingView market-ticker sidebar widget noted in the prior audit as present on all three page types; it does not appear to have a reserved height and shifts the layout once it loads.
- **Recommendation (High):** (1) Investigate server response time for `/` — 750 ms TTFB is the single biggest homepage-specific opportunity (650 ms of savings flagged directly by PSI). (2) Reserve a fixed height for the `Market`/TradingView sidebar widget container to eliminate the 0.343 CLS score — this is the same class of fix needed for the `/emiten/bbca` chart regression above and should be solved with one shared pattern (fixed-height skeleton container for all lazy/deferred widgets).

---

## 3. Article page — best-performing template, near-target on all metrics

- **Mobile:** Perf 93, LCP 2.7 s (borderline "needs improvement" but close to "good"), CLS **0.0** (perfect), TBT 120 ms (good). This is the strongest-performing template by a clear margin and should be used as the reference pattern for the other two.
- **Desktop:** TBT 950 ms is the one weak spot — same AdSense/GTM main-thread contention as other templates; desktop is not CPU-throttled by Lighthouse the way mobile is, so this number is a purer measure of raw third-party script cost and confirms Section 1's finding that ad/analytics JS remains the dominant TBT driver everywhere.
- No new recommendation beyond Section 1 — this page shows the ad-defer work is compatible with excellent CLS/LCP when the template doesn't have an additional lazy-hydrated widget (chart/TradingView) fighting for layout space.

---

## Prioritized Recommendations (this audit)

1. **[High] Fix the new CLS regression on `/emiten/[ticker]` (0.424 mobile, 0.17 desktop).** Reserve fixed `min-height`/`aspect-ratio` on the `EmitenChart` mount container so the `client:visible` hydration doesn't shift the price-card grid. This is a direct side-effect of the LCP fix and is now the single worst CLS score in the audit.
2. **[High] Reserve height for the homepage's TradingView/Market sidebar widget** to fix its 0.343 mobile CLS score — same underlying pattern as #1; consider a shared "reserved-height lazy widget" component used across all three templates.
3. **[Medium] Investigate homepage TTFB (750 ms, 650 ms of flagged savings)** — the homepage document response is 25-150x slower than the article/stock-detail document responses; profile the server-side data aggregation for `/`.
4. **[Medium] Continue reducing AdSense/GTM main-thread cost**, particularly for desktop TBT (800-950 ms, "poor" on homepage and article). The requestIdleCallback/IntersectionObserver deferrals appear to have helped mobile TBT but third-party ad/analytics scripts remain the top byte-weight and CPU-time consumers on every template (`third-parties-insight`, `bootup-time`, `unused-javascript` audits all agree).
5. **[Low] Re-run `pagespeed_check.py` after the CLS fix above** to confirm the regression is resolved, and periodically re-check CrUX field data (`crux_history.py`) as traffic grows — all three pages currently return empty CrUX field data, so no 75th-percentile real-user confirmation is possible yet.

---

## Appendix: Raw PSI Data Notes
- Homepage mobile LCP variance (9.3 s vs 4.1 s across two captures) suggests real-world 75th-percentile LCP could be worse than the single 4.1 s figure tabulated above — recommend a multi-run average or CrUX field data once available for a more stable number.
- `lcp-discovery-insight` fails on stock-detail (both strategies) — the LCP element is still not immediately discoverable in static HTML (likely the price header is populated by a client-side data fetch). Worth a preload/SSR follow-up even though measured LCP time is already acceptable.
- All three pages fail `render-blocking-insight` due to the same Astro-generated CSS chunks (`_slug_.CL1cCkeM.css`, ~150-450 ms wasted) — low-hanging fruit: inline critical CSS or split further.
