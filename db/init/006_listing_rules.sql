-- Listing rules: "Other - type it" for fabric, colour and format, and a 2 kg minimum listing.
-- Idempotent so it can also be applied to an existing database:
--   docker compose exec -T db psql -U rethread -d rethread < db/init/006_listing_rules.sql

-- 'other' is allowed on LOTS only. Requests keep their own explicit lists (CHECKs in
-- 001_schema.sql), so a maker always asks for a known fabric and matching stays exact.
ALTER DOMAIN fabric_family DROP CONSTRAINT IF EXISTS fabric_family_check;
ALTER DOMAIN fabric_family ADD CONSTRAINT fabric_family_check CHECK (VALUE IN (
  'cotton','denim','polyester','nylon','wool','silk','linen','viscose',
  'elastane_blend','mixed','unknown','other'));
ALTER DOMAIN fabric_format DROP CONSTRAINT IF EXISTS fabric_format_check;
ALTER DOMAIN fabric_format ADD CONSTRAINT fabric_format_check CHECK (VALUE IN (
  'large_patch','medium_patch','small_patch','strip','narrow_strip','trim','mixed_pieces','other'));
ALTER DOMAIN fabric_colour DROP CONSTRAINT IF EXISTS fabric_colour_check;
ALTER DOMAIN fabric_colour ADD CONSTRAINT fabric_colour_check CHECK (VALUE IN (
  'white','black','grey','red','pink','orange','yellow','green','blue','navy',
  'purple','brown','beige','multicolour','printed','other'));

ALTER TABLE material_lots ADD COLUMN IF NOT EXISTS fabric_other text;
ALTER TABLE material_lots ADD COLUMN IF NOT EXISTS colour_other text;
ALTER TABLE material_lots ADD COLUMN IF NOT EXISTS format_other text;
ALTER TABLE material_lots DROP CONSTRAINT IF EXISTS lot_other_needs_text;
ALTER TABLE material_lots ADD CONSTRAINT lot_other_needs_text CHECK (
  (fabric_family <> 'other' OR fabric_other IS NOT NULL) AND
  (colour <> 'other' OR colour_other IS NOT NULL) AND
  ("format" <> 'other' OR format_other IS NOT NULL));

-- Minimum listing of 2 kg. NOT VALID: older rows listed before the rule stay readable.
ALTER TABLE material_lots DROP CONSTRAINT IF EXISTS lot_min_listing;
ALTER TABLE material_lots ADD CONSTRAINT lot_min_listing CHECK (estimated_g >= 2000) NOT VALID;
