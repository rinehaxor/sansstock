-- Fix: meta_description truncated mid-word (naive character-limit cut from whatever
-- external tool originally generated these, e.g. "...Simak selengkapn").
-- Safe fix: NULL out the broken meta_description so the article page's existing
-- fallback (`article.meta_description || article.summary`) uses the complete,
-- editorially-written `summary` field instead. No new text is invented here.

-- STEP 1 — Preview affected rows before touching anything. Eyeball a few to confirm
-- the meta_description really does look cut off and the summary really is the
-- better, complete version.
SELECT id, title, meta_description, summary
FROM articles
WHERE meta_description IS NOT NULL
  AND length(meta_description) BETWEEN 145 AND 170
  AND meta_description !~ '[.!?…]\s*$'   -- doesn't end with sentence-ending punctuation
  AND summary IS NOT NULL
  AND length(summary) > length(meta_description)
ORDER BY id;

-- STEP 2 — Once you've confirmed STEP 1's list looks right, run this to null out
-- the broken meta_description for exactly those rows (same WHERE clause).
-- UPDATE articles
-- SET meta_description = NULL,
--     updated_at = NOW()
-- WHERE meta_description IS NOT NULL
--   AND length(meta_description) BETWEEN 145 AND 170
--   AND meta_description !~ '[.!?…]\s*$'
--   AND summary IS NOT NULL
--   AND length(summary) > length(meta_description);
