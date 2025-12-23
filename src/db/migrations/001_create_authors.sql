-- Migration: Create Authors Table and Update Articles
-- Purpose: Implement author system for E-E-A-T SEO improvement
-- Date: 2024-12-23

-- =====================================================
-- STEP 1: Create Authors Table
-- =====================================================

CREATE TABLE IF NOT EXISTS authors (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  slug VARCHAR(255) UNIQUE NOT NULL,
  email VARCHAR(255) UNIQUE,
  bio TEXT,
  photo_url TEXT,
  credentials TEXT[], -- Array of credentials like ["CFA", "CFP", "MBA Finance"]
  job_title VARCHAR(255), -- e.g., "Senior Financial Analyst"
  social_links JSONB, -- JSON object: {"linkedin": "url", "twitter": "url", "facebook": "url"}
  expertise_areas TEXT[], -- Array of expertise: ["Saham", "IPO", "Analisis Fundamental"]
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_authors_slug ON authors(slug);
CREATE INDEX IF NOT EXISTS idx_authors_email ON authors(email);
CREATE INDEX IF NOT EXISTS idx_authors_is_active ON authors(is_active);

-- =====================================================
-- STEP 2: Insert Default Author
-- =====================================================

INSERT INTO authors (
  name, 
  slug, 
  email, 
  bio, 
  job_title,
  credentials,
  expertise_areas,
  is_active
) VALUES (
  'Tim Redaksi EmitenHub',
  'tim-redaksi-emitenhub',
  'redaksi@emitenhub.com',
  'Tim redaksi EmitenHub terdiri dari analis keuangan berpengalaman yang fokus pada pasar modal Indonesia, dengan keahlian dalam analisis fundamental, teknikal, dan berita ekonomi.',
  'Financial Analyst & Editor',
  ARRAY['Financial Analysis', 'Market Research'],
  ARRAY['Saham', 'IPO', 'Pasar Modal', 'Ekonomi', 'Analisis Fundamental'],
  true
) ON CONFLICT (slug) DO NOTHING;

-- =====================================================
-- STEP 3: Add author_id to Articles Table
-- =====================================================

-- Add column if it doesn't exist
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'articles' AND column_name = 'author_id'
  ) THEN
    ALTER TABLE articles ADD COLUMN author_id INTEGER REFERENCES authors(id);
  END IF;
END $$;

-- Create index for performance
CREATE INDEX IF NOT EXISTS idx_articles_author_id ON articles(author_id);

-- =====================================================
-- STEP 4: Assign Default Author to Existing Articles
-- =====================================================

-- Update all articles without an author to use default author
UPDATE articles 
SET author_id = (SELECT id FROM authors WHERE slug = 'tim-redaksi-emitenhub')
WHERE author_id IS NULL;

-- =====================================================
-- STEP 5: Create Updated_at Trigger for Authors
-- =====================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_authors_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to automatically update updated_at
DROP TRIGGER IF EXISTS trigger_update_authors_updated_at ON authors;
CREATE TRIGGER trigger_update_authors_updated_at
  BEFORE UPDATE ON authors
  FOR EACH ROW
  EXECUTE FUNCTION update_authors_updated_at();

-- =====================================================
-- VERIFICATION QUERIES
-- =====================================================

-- Verify authors table created
SELECT 'Authors table created' AS status, COUNT(*) AS author_count FROM authors;

-- Verify default author exists
SELECT 'Default author' AS status, name, slug FROM authors WHERE slug = 'tim-redaksi-emitenhub';

-- Verify articles have authors
SELECT 
  'Articles with authors' AS status,
  COUNT(*) AS total_articles,
  COUNT(author_id) AS articles_with_author,
  COUNT(*) - COUNT(author_id) AS articles_without_author
FROM articles;

-- Show sample articles with authors
SELECT 
  a.id,
  a.title,
  au.name AS author_name
FROM articles a
LEFT JOIN authors au ON a.author_id = au.id
LIMIT 5;
