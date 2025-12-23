# Database Migration Instructions

## How to Run the Author System Migration

### Option 1: Using Supabase Dashboard (Recommended)

1. **Open Supabase Dashboard**

   -  Go to: https://supabase.com/dashboard
   -  Select your project: `sansstocks`

2. **Navigate to SQL Editor**

   -  Click "SQL Editor" in left sidebar
   -  Click "New query"

3. **Copy & Paste Migration**

   -  Open file: `src/db/migrations/001_create_authors.sql`
   -  Copy entire content
   -  Paste into SQL Editor

4. **Run Migration**

   -  Click "Run" button
   -  Wait for success message
   -  Check verification queries at bottom

5. **Verify Success**
   -  You should see:
      -  "Authors table created" with count
      -  "Default author" showing "Tim Redaksi EmitenHub"
      -  "Articles with authors" showing all articles have authors

### Option 2: Using psql Command Line

```bash
# Connect to your Supabase database
psql "postgresql://postgres:[YOUR-PASSWORD]@[YOUR-PROJECT-REF].supabase.co:5432/postgres"

# Run migration
\i src/db/migrations/001_create_authors.sql

# Exit
\q
```

### Option 3: Using Supabase CLI

```bash
# If you have Supabase CLI installed
supabase db push

# Or run specific migration
supabase db execute --file src/db/migrations/001_create_authors.sql
```

---

## Verification Steps

After running migration, verify in Supabase Dashboard:

### 1. Check Authors Table

```sql
SELECT * FROM authors;
```

Should show "Tim Redaksi EmitenHub"

### 2. Check Articles Table

```sql
SELECT id, title, author_id FROM articles LIMIT 5;
```

All articles should have `author_id` populated

### 3. Test Join Query

```sql
SELECT
  a.title,
  au.name AS author_name
FROM articles a
LEFT JOIN authors au ON a.author_id = au.id
LIMIT 5;
```

Should show articles with author names

---

## Rollback (If Needed)

If something goes wrong, run the rollback script:

```sql
-- In Supabase SQL Editor, run:
-- File: src/db/migrations/001_create_authors_rollback.sql
```

This will:

-  Remove `author_id` from articles
-  Drop authors table
-  Remove all related indexes and triggers

---

## Next Steps After Migration

Once migration is successful:

1. ✅ Test author pages: `http://localhost:4322/author/tim-redaksi-emitenhub`
2. ✅ Test authors directory: `http://localhost:4322/authors`
3. ✅ Proceed to Phase 5: Article Integration
4. ✅ Update article pages to show author info

---

## Common Issues

### Issue: "relation authors already exists"

**Solution:** Table already created. Skip to verification steps.

### Issue: "column author_id already exists"

**Solution:** Column already added. This is fine, migration is idempotent.

### Issue: Articles don't have authors

**Solution:** Run this query manually:

```sql
UPDATE articles
SET author_id = (SELECT id FROM authors WHERE slug = 'tim-redaksi-emitenhub')
WHERE author_id IS NULL;
```

---

## Ready to Run?

**Before running migration:**

-  [ ] Backup database (optional but recommended)
-  [ ] Review migration SQL file
-  [ ] Ensure you have database access

**After running migration:**

-  [ ] Verify tables created
-  [ ] Verify default author exists
-  [ ] Verify articles have authors
-  [ ] Test author pages locally
