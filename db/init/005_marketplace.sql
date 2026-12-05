-- Marketplace: priced products, guest orders and simulated payment.
-- Idempotent so it can also be applied to an existing database:
--   docker compose exec -T db psql -U rethread -d rethread < db/init/005_marketplace.sql

-- Handmade clothing joins the product types.
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_product_type_check;
ALTER TABLE products ADD CONSTRAINT products_product_type_check CHECK (product_type IN
  ('patchwork_bag','purse','pouch','hair_accessory','fabric_jewellery','home_decor','clothing','other'));

ALTER TABLE products ADD COLUMN IF NOT EXISTS price_inr integer CHECK (price_inr IS NULL OR price_inr > 0);
ALTER TABLE products ADD COLUMN IF NOT EXISTS artisan_note text NOT NULL DEFAULT '';
-- Stock bound, same idea as lot_allocation_bounds: overselling is impossible even if app code is wrong.
ALTER TABLE products ADD COLUMN IF NOT EXISTS units_sold integer NOT NULL DEFAULT 0;
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_stock_bounds;
ALTER TABLE products ADD CONSTRAINT products_stock_bounds CHECK (units_sold >= 0 AND units_sold <= quantity);

CREATE TABLE IF NOT EXISTS orders (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code            text NOT NULL UNIQUE,
  buyer_name      text NOT NULL,              -- private: buyer, makers in the order, admin
  buyer_phone     text NOT NULL,              -- private
  buyer_email     text,                       -- private
  address_line    text NOT NULL,              -- private
  city            text NOT NULL,
  pincode         text NOT NULL CHECK (pincode ~ '^[1-9][0-9]{5}$'),
  payment_method  text NOT NULL CHECK (payment_method IN ('upi','cod')),
  payment_status  text NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending','paid')),
  status          text NOT NULL DEFAULT 'awaiting_payment' CHECK (status IN
                    ('awaiting_payment','placed','shipped','delivered','cancelled')),
  total_inr       integer NOT NULL CHECK (total_inr > 0),
  consent_at      timestamptz NOT NULL,
  is_demo         boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now(),
  paid_at         timestamptz,
  CHECK (payment_status <> 'paid' OR paid_at IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS orders_created_idx ON orders (created_at DESC);

CREATE TABLE IF NOT EXISTS order_items (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id       uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id     uuid NOT NULL REFERENCES products(id),
  maker_id       uuid NOT NULL REFERENCES users(id),
  quantity       integer NOT NULL CHECK (quantity BETWEEN 1 AND 20),
  unit_price_inr integer NOT NULL CHECK (unit_price_inr > 0),
  shipped_at     timestamptz,
  UNIQUE (order_id, product_id)
);
CREATE INDEX IF NOT EXISTS order_items_maker_idx ON order_items (maker_id);
