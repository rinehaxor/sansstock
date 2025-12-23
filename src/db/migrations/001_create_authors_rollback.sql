-- Rollback Migration: Remove Authors Table
-- Purpose: Rollback author system changes if needed
-- Date: 2024-12-23

-- =====================================================
-- STEP 1: Remove author_id from Articles
-- =====================================================

-- Drop index
DROP INDEX IF EXISTS idx_articles_author_id;

-- Remove column
ALTER TABLE articles DROP COLUMN IF EXISTS author_id;

-- =====================================================
-- STEP 2: Drop Authors Table
-- =====================================================

-- Drop trigger
DROP TRIGGER IF EXISTS trigger_update_authors_updated_at ON authors;

-- Drop function
DROP FUNCTION IF EXISTS update_authors_updated_at();

-- Drop indexes
DROP INDEX IF EXISTS idx_authors_slug;
DROP INDEX IF EXISTS idx_authors_email;
DROP INDEX IF EXISTS idx_authors_is_active;

-- Drop table
DROP TABLE IF EXISTS authors CASCADE;

-- =====================================================
-- VERIFICATION
-- =====================================================

SELECT 'Rollback complete' AS status;
