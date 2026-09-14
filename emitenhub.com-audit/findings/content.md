# Content Quality / E-E-A-T Audit — emitenhub.com (FOLLOW-UP)

**Audit date:** 2026-09-11
**Type:** Follow-up to prior audit (see git history for original `content.md`)

Sampled: 21 total pages — the 2 originally-flagged articles (TINS, Bakrie Group), 13 newly-published articles from the live sitemap (IDs 947–964, spanning `/saham/`, `/investasi/` verticals), 5 older archive articles pulled by direct ID (50, 100, 300, 500, 700, spanning Sep 2025–2026 publish dates) to test whether the fix was backfilled or only applied going forward, and the new `/pedoman-editorial` page. All fetched as raw HTML (`render_page.py --mode never --output`) and inspected directly (regex/manual), since `--json` truncates `extracted_text`/`content` fields on this tool version.

---

## Finding 1 (RESOLVED): AI-generation meta-commentary artifact — no longer found live

**Severity:** Was Critical → now Resolved (verify-closed)

**Prior issue:** Raw AI assistant notes ("Satu catatan angka sebelum lanjut...", "Delapan paragraf.") were published inside `NewsArticle.articleBody` and the visible article body on at least the TINS and Bakrie Group articles.

**Current verification:**
- Grepped all 21 sampled pages (raw HTML + JSON-LD `articleBody`) for the exact previously-leaked strings ("catatan angka", "Delapan/Tujuh/Sembilan/Satu catatan", "kemungkinan salah satu salah ketik", "sebaiknya kamu", "aku tampilkan") and a broader set of generic LLM-leak markers ("as an AI", "I cannot provide", "catatan editor", "[placeholder]", "TODO:", etc.) — **zero hits across every sampled page**, including the two specific articles named in the original finding.
- Re-fetched `/saham/837/saham-timah-tins-...` and `/saham/835/rapor-emiten-grup-bakrie-...` directly: both now render clean, professional editorial copy in `articleBody` and the visible DOM, with no leaked instructions.
- Extended the check beyond the two known-bad articles and beyond just recently-published content: sampled 5 archive articles by raw ID (50, 100, 300, 500, 700) predating the fix window — all clean. This indicates the defect was corrected via a retroactive content fix / re-generation pass, not just prevented for new articles going forward.
- The new `/pedoman-editorial` page (see Finding 4) explicitly commits to checking for "tidak ada teks sisa proses penyusunan (seperti catatan internal atau instruksi editing) yang ikut terpublikasi" as part of pre-publish review — directly addressing this defect class in policy.

**Conclusion: the AI-artifact leak class is fully gone from the sampled set.** Recommend the site keep an automated pre-publish linter (as recommended in the original audit) as an ongoing safeguard rather than relying solely on manual review, since this was clearly a pipeline defect that could recur with a future prompt/template change.

---

## Finding 2 (New — Medium, YMYL accuracy): Underlying factual contradiction behind the old TINS artifact was never reconciled

**Severity:** Medium (downgraded from the original Critical, since the untrustworthy AI-meta-text wrapper is gone, but the substance issue persists)

**Evidence:** The TINS article's `articleBody` (both sampled fetches) still contains two different net-profit growth figures for the same period without reconciliation:
1. "...laba bersih TINS pada enam bulan pertama 2026 naik **804,7%** dibandingkan periode sama tahun lalu" — attributed to a claim in President Prabowo's speech.
2. "Sepanjang enam bulan 2026, TINS mencatatkan laba bersih Rp2,7 triliun, **melesat 894,7% YoY**." — presented as the company's reported H1/2026 result.

The original AI artifact was literally an assistant flagging this exact discrepancy ("Persentase lonjakan laba bersih TINS muncul dua kali dengan angka berbeda... Kemungkinan salah satu salah ketik") before someone stripped the note but apparently did not resolve or annotate the underlying number conflict it was pointing at.

**Why it matters:** This is still a YMYL financial-accuracy issue — a reader or an AI system citing this article could report either 804.7% or 894.7% profit growth for TINS with no way to tell which is correct, or that one number is Prabowo's public claim vs. the company's audited figure (a legitimate distinction that the article never makes explicit). This is exactly the kind of unreconciled-figure problem the new `/pedoman-editorial` policy claims to guard against ("angka finansial konsisten dengan laporan sumber").

**Recommendation:**
- Verify the correct H1/2026 net profit growth figure for TINS against the actual financial statement and either (a) correct one of the two numbers, or (b) add one clarifying clause explicitly distinguishing "klaim Presiden Prabowo dalam pidato" from "angka resmi laporan keuangan TINS" if both are legitimately different bases/sources.
- Since `/pedoman-editorial` now publishes a corrections policy, this is a good candidate to run through that exact process and set a precedent — update `dateModified` and log per the site's own new "Kesalahan substansial" correction-note commitment.
- Consider adding this reconciliation check (same metric cited twice with different values in one article) to whatever automated pre-publish check is built for Finding 1.

---

## Finding 3 (New — Positive): "Ringkasan Cepat" summary box + speakable schema fix

**Severity:** Informational (positive improvement)

**Evidence:**
- Every one of the 15 newly-sampled current articles (100%) now opens with a "Ringkasan Cepat" (Quick Summary) callout: `<h2>Ringkasan Cepat</h2><p class="article-summary text-lg text-gray-700 leading-relaxed">...</p>`, containing a dense, well-written 2-4 sentence abstract with concrete figures (e.g., BBTN: "menargetkan dividend payout ratio sekitar 20%... lonjakan laba bersih 40,8% menjadi Rp2,4 triliun...").
- The `NewsArticle` JSON-LD `speakable.cssSelector` is `["h1", ".article-summary", ".article-content p:first-of-type"]` — this selector now resolves to a real, populated DOM element (previously flagged elsewhere as broken/non-matching). Confirmed via raw HTML inspection that `.article-summary` exists and is populated on every sampled article.
- This is a genuine, concrete AI-citation-readiness improvement: a dense, self-contained, quotable summary at a stable, schema-declared selector is exactly what AI answer engines and voice/speakable surfaces want to extract.

**Recommendation:** None required — this is working as intended. Minor polish: consider also wiring the summary into `NewsArticle.description` / meta description if not already aligned, so search snippets and the speakable summary stay consistent (not verified in this pass — worth a quick check).

---

## Finding 4 (New — Positive, partially addresses prior Finding 3): `/pedoman-editorial` published

**Severity:** Informational (positive), with one residual gap

**Evidence:** `/pedoman-editorial` ("Pedoman Editorial & Kebijakan Koreksi") is live, listed in `sitemap.xml`, linked from the footer, and substantively covers:
1. **Content production process** — explicitly discloses AI-assisted research/drafting ("Sebagian artikel di EmitenHub disusun dengan bantuan riset dan alat berbasis AI...") and states every draft goes through editorial review before publishing. Names primary sources: emiten financial statements, IDX/BEI disclosures, company press releases, Yahoo Finance market data.
2. **Pre-publish review** — explicitly commits to checking that financial figures match source reports and that "tidak ada teks sisa proses penyusunan... yang ikut terpublikasi" (i.e., directly names and commits to preventing the exact Finding 1 defect class) and that factual claims are traceable to original sources.
3. **Correction policy** — a three-tier severity model (factual/numeric errors → updated ASAP after re-verification; minor typos → fixed silently; substantial errors changing conclusions → updated with an explicit correction note) and states `dateModified` reflects the last substantive revision.
4. **Independence/COI** — states the newsroom doesn't accept compensation to influence coverage and that sponsored content would be explicitly labeled.
5. **Error reporting** — a contact email for readers to flag errors, with a stated few-business-days review target.
6. Cross-links to `/disclaimer` and `/tentang-kami`, and carries a visible "Terakhir diperbarui: 11 September 2026" date.

This is a strong, genuine response to the original audit's Finding 3 (missing editorial/corrections policy) and, notably, is self-aware enough to name the exact AI-leak defect class as something the review process now checks for.

**Residual gaps:**
- The page is policy-only — there's no visible, dated corrections log/changelog on individual articles (e.g., a "Diperbarui: [date] — [what changed]" note), so readers can't verify the 3-tier correction policy is actually being followed on any given article. Finding 2 above (TINS contradiction) is a live test case: if this policy is real, it should be visibly correctable.
- Minor extraction bug: the "Laporkan Kesalahan" contact email renders as literal `[email&#160;protected]` in raw/no-JS HTML (a Cloudflare email-obfuscation placeholder that presumably decodes client-side via JS). Not verified whether it decodes correctly in a real browser — worth a quick manual check, since a broken contact email undermines the correction-reporting workflow this page exists to enable.

**Recommendation:**
- Add a visible per-article correction/update note (not just `dateModified` in schema) so the corrections policy is auditable in practice, not just on paper.
- Verify the obfuscated email address actually renders/decodes for real users (test with JS enabled and with a screen reader / no-JS fallback).

---

## Finding 5 (Carried over, still open — Medium/High): Author bios remain generic/boilerplate

**Severity:** High — unchanged, known and accepted gap (per task scope, not re-flagging as new, only re-confirming status)

**Evidence:** All 15 newly-sampled articles across distinct beats (banking, energy, mining, EVs, IPOs, corporate actions) are credited to the same single byline, "Rio Henanto," with `Person` schema still showing `"image": null`-equivalent (no visible author photo in rendered HTML) and the same generic one-sentence description used site-wide ("Salah satu Tim redaksi EmitenHub terdiri dari analis keuangan berpengalaman..."). Confirmed this is still the same boilerplate text/structure as the original audit. The task brief notes a second author exists with a near-identical bio; not independently re-verified in this pass since it's an accepted, already-documented gap — no new evidence changes this status.

**Status: still open, no regression, no improvement.** No new recommendation beyond the original (real photos, individualized bios, credentials, `sameAs` links) — deferred per known data availability constraint.

---

## Finding 6 (Carried over): Freshness signals remain strong

**Severity:** Informational (positive)

**Evidence:** Spot-checked `datePublished`/`dateModified` on multiple newly-sampled articles — both accurate to the millisecond and current relative to fetch time (e.g., one article published 2026-09-10, another 2026-09-08, matching sitemap `lastmod`). No regression from the prior audit; this remains a genuine strength.

---

## Finding 7 (Carried over, re-verified): Content depth acceptable for market-news format; word counts vary by piece complexity

**Severity:** Low / Informational

**Evidence:** `wordCount` values pulled directly from `NewsArticle` JSON-LD across the 15 newly-sampled articles range from 185 to 1,847 words (median roughly 550-680), consistent with the prior audit's finding that short/medium market-update pieces (200-700 words) sit below the skill's generic 1,500-word blog-post floor but are appropriate for the news-brief format, while longer explainer/analysis pieces (`/investasi/964/analisis-fundamental-saham` at 1,847 words, `/investasi/957/apa-itu-rups` at 1,065 words) meet or exceed it. No thin-content or duplicate-content red flags observed in this sample — each article's `articleBody` is topic-specific with named entities, tickers, and figures unique to its subject (no templated/boilerplate body text detected across the 15 samples, aside from the shared "Ringkasan Cepat" heading label itself, which is a UI label, not content).

**Recommendation:** Unchanged from prior audit — continue treating word count as a topical-coverage floor, not a target; the format-appropriate short news pieces are fine as-is.

---

## Summary Score

- **Content quality score (heuristic, 0-100):** ~78/100 overall for the sampled set — a substantial improvement from the prior ~55/100. The critical trust-destroying defect (Finding 1) is verified resolved across both old and new content. Score is held back primarily by the still-open author-verifiability gap (Finding 5, unchanged) and the newly-surfaced residual factual contradiction in the TINS article (Finding 2) that shows the corrections-policy commitment hasn't yet been exercised on the one article where it's most needed.
- **E-E-A-T breakdown (this skill's internal weighting model):**
  - Experience (20%): Low-Medium — unchanged; still synthesis-of-data reporting with no first-hand/original-reporting signals disclosed.
  - Expertise (25%): Low-Medium — unchanged; single generic byline across all beats, no credentials/photos (Finding 5, still open).
  - Authoritativeness (25%): Medium (slight improvement) — the new editorial policy page and consistent schema markup add a credible-process signal even without external third-party citations of the site.
  - Trustworthiness (30%): Medium-High (significant improvement from Low) — the critical AI-artifact defect is resolved and a real corrections/editorial-independence policy now exists and is linked site-wide; held back only by Finding 2 (an unfixed numeric contradiction that the new policy specifically claims to catch) and the still-generic author trust signals.
- **AI citation readiness:** High (improved from Medium) — the new "Ringkasan Cepat" block plus a correctly-matching `speakable` CSS selector gives AI answer engines and voice assistants a clean, dense, schema-declared quotable summary on every article; entity-dense body prose with concrete tickers/figures remains a strength. The one open risk for AI citation accuracy is Finding 2 — any system extracting "TINS profit growth" from this specific article could surface either of two conflicting numbers.

## Bottom line for this follow-up

**The originally-flagged AI-artifact leak (leaked assistant meta-commentary like "catatan angka" / "Delapan paragraf" published live in article bodies) is fully resolved** — confirmed absent on both originally-flagged articles, 13 other recently-published articles, and 5 older archive articles spanning back to ID 50, with zero hits for the specific leaked strings or a broader set of generic LLM-leak markers. New since the last audit: a "Ringkasan Cepat" summary block (now correctly wired to a functioning `speakable` schema selector) improves AI-citation readiness, and a substantive `/pedoman-editorial` corrections/editorial-policy page directly addresses the prior report's Finding 3 and even explicitly names the old defect class as something its review process now checks for. The one notable new finding is that the *specific number conflict* behind the original TINS artifact (804.7% vs. 894.7% profit growth) was never actually reconciled — only the AI's flag of it was deleted — which is a good real-world test case for whether the new corrections policy gets applied in practice. Author bios remain an open, previously-accepted gap with no change.
