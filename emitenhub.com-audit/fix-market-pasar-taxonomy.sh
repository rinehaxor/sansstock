#!/usr/bin/env bash
# Merge the fragmented /pasar/ category (8 articles) into /market/ (67 articles) -- two
# category rows covering the same topic split indexing/authority across two URL prefixes,
# and the /categories hub only links to one anyway. Reassigning article.category_id is enough:
# src/pages/[category]/[id]/[slug].astro already 301-redirects any request whose URL category
# segment doesn't match the article's current category to the correct URL (see the "Verify
# category matches" check), so every existing /pasar/{id}/{slug} link automatically starts
# 301-ing to /market/{id}/{slug} the moment this runs -- no separate redirect rule needed.
#
# Usage (run from the project root on the VPS, where .env lives):
#   bash emitenhub.com-audit/fix-market-pasar-taxonomy.sh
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

echo "== Preview: 'market' and 'pasar' categories =="
psql "$DATABASE_URL" -c "
SELECT c.id, c.name, c.slug,
       (SELECT COUNT(*) FROM articles a WHERE a.category_id = c.id AND a.status = 'published') AS article_count
FROM categories c
WHERE c.slug IN ('market', 'pasar')
ORDER BY c.slug;
"

MARKET_ID=$(psql "$DATABASE_URL" -t -A -c "SELECT id FROM categories WHERE slug = 'market' LIMIT 1;")
PASAR_ID=$(psql "$DATABASE_URL" -t -A -c "SELECT id FROM categories WHERE slug = 'pasar' LIMIT 1;")

if [ -z "$MARKET_ID" ] || [ -z "$PASAR_ID" ]; then
  echo "Error: could not find both a 'market' and a 'pasar' category row (market_id='$MARKET_ID' pasar_id='$PASAR_ID'). Nothing to merge." >&2
  exit 1
fi

echo ""
echo "market category id = $MARKET_ID"
echo "pasar  category id = $PASAR_ID"
echo ""
echo "This will:"
echo "  1. Reassign every article currently in category_id=$PASAR_ID to category_id=$MARKET_ID"
echo "     (existing /pasar/{id}/{slug} links will then 301 to /market/{id}/{slug} automatically"
echo "     via the app's own canonical-category-slug redirect -- no extra redirect rule needed)."
echo "  2. Delete the now-empty 'pasar' category row (id=$PASAR_ID)."
read -r -p "Proceed with the merge? [y/N] " CONFIRM

if [[ "$CONFIRM" =~ ^[Yy]$ ]]; then
  psql "$DATABASE_URL" -c "
  UPDATE articles
  SET category_id = $MARKET_ID,
      updated_at = NOW()
  WHERE category_id = $PASAR_ID;
  "
  psql "$DATABASE_URL" -c "
  DELETE FROM categories WHERE id = $PASAR_ID;
  "
  echo "Done. 'pasar' merged into 'market' (id=$MARKET_ID)."
else
  echo "Cancelled. No changes made."
fi
