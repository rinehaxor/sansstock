BEGIN;

CREATE TABLE IF NOT EXISTS automation_api_key (
   singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
   token_sha256 text CHECK (token_sha256 ~ '^[a-f0-9]{64}$'),
   updated_at timestamptz NOT NULL DEFAULT now()
);

COMMIT;
