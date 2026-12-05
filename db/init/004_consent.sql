-- Explicit consent recorded at registration (HackBites rule: no personal data
-- without consent). Seeded demo accounts are fictional and have no consent row.
-- IF NOT EXISTS lets this file also be applied to an existing database:
--   docker compose exec -T db psql -U rethread -d rethread < db/init/004_consent.sql

ALTER TABLE users ADD COLUMN IF NOT EXISTS consent_at timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS consent_version text;
