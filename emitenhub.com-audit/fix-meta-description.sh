#!/usr/bin/env bash
# Fix meta_description values that got truncated mid-word by whatever external tool
# originally generated them (e.g. "...Simak selengkapn"). Safe fix: NULL out the broken
# meta_description so the article page's existing fallback (meta_description || summary)
# uses the complete, editorially-written `summary` field instead. No new text is invented.
#
# Usage (run from the project root on the VPS, where .env lives):
#   bash emitenhub.com-audit/fix-meta-description.sh
#
# Always shows a preview first and asks for confirmation before changing anything.

set -euo pipefail

ENV_FILE=".env"
if [ ! -f "$ENV_FILE" ]; then
  echo "Error: $ENV_FILE not found. Run this script from the project root (where .env lives)." >&2
  exit 1
fi

DATABASE_URL=$(grep -E '^DATABASE_URL=' "$ENV_FILE" | head -1 | cut -d '=' -f2- | tr -d '\r')
if [ -z "$DATABASE_URL" ]; then
  echo "Error: DATABASE_URL not found in $ENV_FILE." >&2
  exit 1
fi

if ! command -v psql >/dev/null 2>&1; then
  echo "Error: psql not found. Install it first, e.g.: sudo apt update && sudo apt install -y postgresql-client" >&2
  exit 1
fi

WHERE_CLAUSE="meta_description IS NOT NULL
  AND length(meta_description) BETWEEN 145 AND 170
  AND meta_description !~ '[.!?…]\\s*\$'
  AND summary IS NOT NULL
  AND length(summary) > length(meta_description)"

echo "== Preview: articles whose meta_description looks cut off mid-word =="
psql "$DATABASE_URL" -c "
SELECT id, title, meta_description, summary
FROM articles
WHERE $WHERE_CLAUSE
ORDER BY id;
"

COUNT=$(psql "$DATABASE_URL" -t -A -c "
SELECT COUNT(*)
FROM articles
WHERE $WHERE_CLAUSE;
")

echo ""
echo "Found $COUNT article(s) matching. This will set meta_description = NULL for exactly"
echo "these rows (the article page already falls back to the summary field automatically)."
read -r -p "Proceed with the update? [y/N] " CONFIRM

if [[ "$CONFIRM" =~ ^[Yy]$ ]]; then
  psql "$DATABASE_URL" -c "
  UPDATE articles
  SET meta_description = NULL,
      updated_at = NOW()
  WHERE $WHERE_CLAUSE;
  "
  echo "Done."
else
  echo "Cancelled. No changes made."
fi
