-- Admin-initiated pickups ("hub stock"): the admin sends a collector to gather listed lots into
-- the hub before any maker has asked for them; an NGO or individual maker later claims the stock.
-- Idempotent so it can also be applied to an existing database:
--   docker compose exec -T db psql -U rethread -d rethread < db/init/007_hub_stock.sql

ALTER TABLE material_requests ADD COLUMN IF NOT EXISTS is_hub_stock boolean NOT NULL DEFAULT false;
ALTER TABLE material_requests ADD COLUMN IF NOT EXISTS claimed_at timestamptz;
CREATE INDEX IF NOT EXISTS material_requests_hub_stock_idx ON material_requests (is_hub_stock) WHERE is_hub_stock;
