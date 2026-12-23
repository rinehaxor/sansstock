BEGIN;

ALTER TABLE articles ADD COLUMN IF NOT EXISTS automation_article_id uuid;

CREATE UNIQUE INDEX IF NOT EXISTS articles_automation_article_id_uidx
   ON articles (automation_article_id);

COMMIT;
