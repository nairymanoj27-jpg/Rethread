-- Rethread core schema (PostgreSQL 16).
-- All weights are integer grams. All primary keys are UUIDs.
-- Public-facing identifiers use random codes such as LOT-26-7K3QX, never UUIDs.

-- ---------------------------------------------------------------------------
-- Shared value domains
-- ---------------------------------------------------------------------------
CREATE DOMAIN fabric_family AS text CHECK (VALUE IN (
  'cotton','denim','polyester','nylon','wool','silk','linen','viscose',
  'elastane_blend','mixed','unknown'));

CREATE DOMAIN fabric_format AS text CHECK (VALUE IN (
  'large_patch','medium_patch','small_patch','strip','narrow_strip','trim','mixed_pieces'));

CREATE DOMAIN fabric_condition AS text CHECK (VALUE IN (
  'clean_dry','dusty','stained','damaged','wet','contaminated','unknown'));

CREATE DOMAIN fabric_colour AS text CHECK (VALUE IN (
  'white','black','grey','red','pink','orange','yellow','green','blue','navy',
  'purple','brown','beige','multicolour','printed'));

CREATE DOMAIN verification_level AS text CHECK (VALUE IN (
  'declared','collector_inspected','processor_verified'));

-- ---------------------------------------------------------------------------
-- Organisations (NGO / collection partners) and users
-- ---------------------------------------------------------------------------
CREATE TABLE organisations (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name                   text NOT NULL,
  category               text NOT NULL CHECK (category IN
                           ('ngo','social_enterprise','community_group','recycler','other')),
  contact_person         text NOT NULL,
  phone                  text,
  email                  text,
  operating_area         text NOT NULL,
  collection_capacity_kg integer NOT NULL DEFAULT 0 CHECK (collection_capacity_kg >= 0),
  collectors_count       integer NOT NULL DEFAULT 0 CHECK (collectors_count >= 0),
  hub_details            text,
  approval_status        text NOT NULL DEFAULT 'pending' CHECK (approval_status IN
                           ('pending','approved','rejected','suspended')),
  review_note            text,
  reviewed_by            uuid,
  reviewed_at            timestamptz,
  is_demo                boolean NOT NULL DEFAULT false,
  created_at             timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username        text NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9_.-]{3,40}$'),
  password_hash   text NOT NULL,
  display_name    text NOT NULL,
  phone           text,
  email           text,
  status          text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  organisation_id uuid REFERENCES organisations(id),
  is_demo         boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE organisations
  ADD CONSTRAINT organisations_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES users(id);

-- A user may hold several explicitly granted roles. 'admin' is never granted by
-- public registration (enforced in the API).
CREATE TABLE user_roles (
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role       text NOT NULL CHECK (role IN ('seller','maker','ngo','collector','processor','admin')),
  granted_by uuid REFERENCES users(id),
  granted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, role)
);

CREATE TABLE seller_profiles (
  user_id      uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  category     text NOT NULL CHECK (category IN ('household','tailoring_shop','workshop')),
  locality     text NOT NULL,
  address_line text NOT NULL,                                   -- private
  lat          double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),    -- private
  lng          double precision NOT NULL CHECK (lng BETWEEN -180 AND 180),  -- private
  availability text
);

CREATE TABLE maker_profiles (
  user_id            uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  maker_type         text NOT NULL CHECK (maker_type IN
                       ('artist','design_student','independent_maker','small_business','ngo','other')),
  organisation_name  text,
  locality           text NOT NULL,
  product_interests  text[] NOT NULL DEFAULT '{}',
  preferred_fabrics  text[] NOT NULL DEFAULT '{}'
);

CREATE TABLE hubs (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES organisations(id),
  name            text NOT NULL,
  address_line    text NOT NULL,
  locality        text NOT NULL,
  lat             double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng             double precision NOT NULL CHECK (lng BETWEEN -180 AND 180),
  is_demo         boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE collectors (
  user_id            uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  organisation_id    uuid NOT NULL REFERENCES organisations(id),
  start_lat          double precision NOT NULL CHECK (start_lat BETWEEN -90 AND 90),
  start_lng          double precision NOT NULL CHECK (start_lng BETWEEN -180 AND 180),
  capacity_g         integer NOT NULL CHECK (capacity_g > 0),
  max_stops          integer NOT NULL DEFAULT 8 CHECK (max_stops > 0),
  max_active_batches integer NOT NULL DEFAULT 2 CHECK (max_active_batches > 0),
  is_available       boolean NOT NULL DEFAULT true,
  vehicle            text,
  is_demo            boolean NOT NULL DEFAULT false
);

-- ---------------------------------------------------------------------------
-- Supply: material lots
-- ---------------------------------------------------------------------------
CREATE TABLE material_lots (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code                text NOT NULL UNIQUE,
  seller_id           uuid NOT NULL REFERENCES users(id),
  fabric_family       fabric_family NOT NULL,          -- supplier-declared
  colour              fabric_colour NOT NULL,
  format              fabric_format NOT NULL,
  condition           fabric_condition NOT NULL,
  estimated_g         integer NOT NULL CHECK (estimated_g BETWEEN 1 AND 500000),  -- never overwritten
  allocated_g         integer NOT NULL DEFAULT 0,
  available_g         integer GENERATED ALWAYS AS (estimated_g - allocated_g) STORED,
  piece_count         integer CHECK (piece_count IS NULL OR piece_count > 0),
  min_dimension_cm    integer CHECK (min_dimension_cm IS NULL OR min_dimension_cm > 0),
  photo_paths         text[] NOT NULL DEFAULT '{}',
  pickup_address      text NOT NULL,                   -- private
  locality            text NOT NULL,                   -- public
  pickup_lat          double precision NOT NULL CHECK (pickup_lat BETWEEN -90 AND 90),    -- private
  pickup_lng          double precision NOT NULL CHECK (pickup_lng BETWEEN -180 AND 180),  -- private
  pickup_availability text,
  available_until     date,
  notes               text,                            -- private
  status              text NOT NULL DEFAULT 'available' CHECK (status IN
                        ('available','partially_reserved','reserved','collected',
                         'withdrawn','expired','rejected')),
  verification        verification_level NOT NULL DEFAULT 'declared',
  is_demo             boolean NOT NULL DEFAULT false,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  -- Inventory bound: stock can never be over-reserved or go negative.
  CONSTRAINT lot_allocation_bounds CHECK (allocated_g >= 0 AND allocated_g <= estimated_g)
);
CREATE INDEX material_lots_match_idx ON material_lots (fabric_family, status) WHERE available_g > 0;
CREATE INDEX material_lots_seller_idx ON material_lots (seller_id);

-- ---------------------------------------------------------------------------
-- Demand: material requests
-- ---------------------------------------------------------------------------
CREATE TABLE material_requests (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code                  text NOT NULL UNIQUE,
  maker_id              uuid NOT NULL REFERENCES users(id),
  title                 text NOT NULL,
  intended_use          text NOT NULL,
  preferred_fabric      fabric_family NOT NULL,
  substitute_fabrics    text[] NOT NULL DEFAULT '{}' CHECK (substitute_fabrics <@ ARRAY[
                          'cotton','denim','polyester','nylon','wool','silk','linen','viscose',
                          'elastane_blend','mixed','unknown']::text[]),
  preferred_colours     text[] NOT NULL DEFAULT '{}' CHECK (preferred_colours <@ ARRAY[
                          'white','black','grey','red','pink','orange','yellow','green','blue','navy',
                          'purple','brown','beige','multicolour','printed']::text[]),
  rejected_colours      text[] NOT NULL DEFAULT '{}' CHECK (rejected_colours <@ ARRAY[
                          'white','black','grey','red','pink','orange','yellow','green','blue','navy',
                          'purple','brown','beige','multicolour','printed']::text[]),
  preferred_formats     text[] NOT NULL DEFAULT '{}' CHECK (preferred_formats <@ ARRAY[
                          'large_patch','medium_patch','small_patch','strip','narrow_strip','trim',
                          'mixed_pieces']::text[]),
  acceptable_conditions text[] NOT NULL DEFAULT '{clean_dry}' CHECK (
                          cardinality(acceptable_conditions) > 0 AND acceptable_conditions <@ ARRAY[
                          'clean_dry','dusty','stained','damaged','wet','unknown']::text[]),
  required_g            integer NOT NULL CHECK (required_g BETWEEN 100 AND 1000000),
  tolerance_pct         integer NOT NULL DEFAULT 10 CHECK (tolerance_pct BETWEEN 0 AND 50),
  min_dimension_cm      integer CHECK (min_dimension_cm IS NULL OR min_dimension_cm > 0),
  deadline              date,
  budget_note           text,
  allocated_g           integer NOT NULL DEFAULT 0 CHECK (allocated_g >= 0),
  status                text NOT NULL DEFAULT 'open' CHECK (status IN
                          ('open','partially_matched','reserved','collection_scheduled',
                           'in_collection','processing','fulfilled','partially_fulfilled',
                           'cancelled')),
  is_demo               boolean NOT NULL DEFAULT false,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX material_requests_maker_idx ON material_requests (maker_id, status);

-- ---------------------------------------------------------------------------
-- Allocations: how much of which lot is reserved for which request
-- ---------------------------------------------------------------------------
CREATE TABLE allocations (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id     uuid NOT NULL REFERENCES material_requests(id),
  lot_id         uuid NOT NULL REFERENCES material_lots(id),
  allocated_g    integer NOT NULL CHECK (allocated_g > 0),
  score          integer NOT NULL CHECK (score BETWEEN 0 AND 100),
  explanation    text NOT NULL,
  status         text NOT NULL DEFAULT 'reserved' CHECK (status IN
                   ('reserved','in_collection','collected','released','expired')),
  reserved_until timestamptz,
  release_reason text,
  released_at    timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  CHECK (status NOT IN ('released','expired') OR released_at IS NOT NULL)
);
-- One active allocation per (request, lot) pair.
CREATE UNIQUE INDEX allocations_active_pair_idx ON allocations (request_id, lot_id)
  WHERE status IN ('reserved','in_collection','collected');
CREATE INDEX allocations_lot_idx ON allocations (lot_id, status);
CREATE INDEX allocations_expiry_idx ON allocations (reserved_until) WHERE status = 'reserved';

-- ---------------------------------------------------------------------------
-- Collection batches and stops
-- ---------------------------------------------------------------------------
CREATE TABLE collection_batches (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code               text NOT NULL UNIQUE,
  request_id         uuid NOT NULL REFERENCES material_requests(id),
  organisation_id    uuid NOT NULL REFERENCES organisations(id),
  hub_id             uuid NOT NULL REFERENCES hubs(id),
  collector_id       uuid REFERENCES users(id),
  status             text NOT NULL DEFAULT 'proposed' CHECK (status IN
                       ('proposed','assigned','in_progress','collected','received',
                        'completed','cancelled')),
  planned_g          integer NOT NULL CHECK (planned_g > 0),
  route_distance_m   integer CHECK (route_distance_m IS NULL OR route_distance_m >= 0),
  assignment_note    text,
  assignment_details jsonb NOT NULL DEFAULT '[]',
  created_at         timestamptz NOT NULL DEFAULT now(),
  assigned_at        timestamptz,
  collected_at       timestamptz,
  received_at        timestamptz,
  completed_at       timestamptz,
  CHECK (status IN ('proposed','cancelled') OR collector_id IS NOT NULL)
);
CREATE UNIQUE INDEX collection_batches_one_active_per_request
  ON collection_batches (request_id) WHERE status <> 'cancelled';
CREATE INDEX collection_batches_collector_idx ON collection_batches (collector_id, status);

CREATE TABLE collection_stops (
  id                           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id                     uuid NOT NULL REFERENCES collection_batches(id),
  allocation_id                uuid NOT NULL UNIQUE REFERENCES allocations(id),
  lot_id                       uuid NOT NULL REFERENCES material_lots(id),
  seq                          integer NOT NULL CHECK (seq > 0),
  planned_g                    integer NOT NULL CHECK (planned_g > 0),
  status                       text NOT NULL DEFAULT 'pending' CHECK (status IN
                                 ('pending','arrived','collected','skipped')),
  actual_g                     integer CHECK (actual_g IS NULL OR actual_g > 0),
  observed_condition           fabric_condition,
  discrepancy_reason           text,
  skip_reason                  text,
  evidence_photo               text,
  arrived_at                   timestamptz,
  collected_at                 timestamptz,
  received_g                   integer CHECK (received_g IS NULL OR received_g >= 0),
  received_condition           fabric_condition,
  receiving_discrepancy_reason text,
  inspection_notes             text,
  received_by                  uuid REFERENCES users(id),
  received_at                  timestamptz,
  CHECK (status <> 'collected' OR (actual_g IS NOT NULL AND observed_condition IS NOT NULL)),
  CHECK (status <> 'skipped' OR skip_reason IS NOT NULL),
  CHECK (received_g IS NULL OR status = 'collected'),
  CONSTRAINT collection_stops_seq_unique UNIQUE (batch_id, seq) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX collection_stops_lot_idx ON collection_stops (lot_id);

-- ---------------------------------------------------------------------------
-- Processing
-- ---------------------------------------------------------------------------
CREATE TABLE processing_batches (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code                text NOT NULL UNIQUE,
  collection_batch_id uuid NOT NULL UNIQUE REFERENCES collection_batches(id),
  organisation_id     uuid NOT NULL REFERENCES organisations(id),
  processor_id        uuid REFERENCES users(id),
  status              text NOT NULL DEFAULT 'pending' CHECK (status IN
                        ('pending','in_progress','completed')),
  input_g             integer NOT NULL CHECK (input_g >= 0),     -- = total received at hub
  usable_g            integer CHECK (usable_g IS NULL OR usable_g >= 0),
  rejected_g          integer CHECK (rejected_g IS NULL OR rejected_g >= 0),
  loss_g              integer CHECK (loss_g IS NULL OR loss_g >= 0),
  verification_level  verification_level NOT NULL DEFAULT 'collector_inspected',
  notes               text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  started_at          timestamptz,
  completed_at        timestamptz,
  -- Mass balance: input = usable + rejected + loss once completed.
  CONSTRAINT processing_mass_balance CHECK (
    status <> 'completed' OR (
      usable_g IS NOT NULL AND rejected_g IS NOT NULL AND loss_g IS NOT NULL
      AND input_g = usable_g + rejected_g + loss_g))
);

CREATE TABLE processing_inputs (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  processing_batch_id uuid NOT NULL REFERENCES processing_batches(id),
  stop_id             uuid NOT NULL UNIQUE REFERENCES collection_stops(id),
  lot_id              uuid NOT NULL REFERENCES material_lots(id),
  input_g             integer NOT NULL CHECK (input_g >= 0),
  usable_g            integer CHECK (usable_g IS NULL OR usable_g >= 0),
  rejected_g          integer CHECK (rejected_g IS NULL OR rejected_g >= 0),
  loss_g              integer CHECK (loss_g IS NULL OR loss_g >= 0),
  rejection_reasons   text[] NOT NULL DEFAULT '{}' CHECK (rejection_reasons <@ ARRAY[
                        'stained','damaged','wet_or_mould','contaminated','wrong_fabric',
                        'too_small','other']::text[]),
  verified_fabric     fabric_family,
  CONSTRAINT processing_input_mass_balance CHECK (
    usable_g IS NULL OR (rejected_g IS NOT NULL AND loss_g IS NOT NULL
                         AND input_g = usable_g + rejected_g + loss_g)),
  CONSTRAINT processing_input_rejection_reason CHECK (
    rejected_g IS NULL OR rejected_g = 0 OR cardinality(rejection_reasons) > 0)
);

-- ---------------------------------------------------------------------------
-- Finished products
-- ---------------------------------------------------------------------------
CREATE TABLE products (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code                text NOT NULL UNIQUE,
  maker_id            uuid NOT NULL REFERENCES users(id),
  processing_batch_id uuid NOT NULL REFERENCES processing_batches(id),
  title               text NOT NULL,
  product_type        text NOT NULL CHECK (product_type IN
                        ('patchwork_bag','purse','pouch','hair_accessory','fabric_jewellery',
                         'home_decor','other')),
  description         text NOT NULL DEFAULT '',
  care_instructions   text NOT NULL DEFAULT '',
  photo_path          text,
  quantity            integer NOT NULL CHECK (quantity > 0),
  material_used_g     integer NOT NULL CHECK (material_used_g > 0),
  status              text NOT NULL DEFAULT 'published' CHECK (status IN
                        ('draft','published','archived')),
  is_demo             boolean NOT NULL DEFAULT false,
  created_at          timestamptz NOT NULL DEFAULT now(),
  published_at        timestamptz
);
CREATE INDEX products_status_idx ON products (status);

-- ---------------------------------------------------------------------------
-- Append-only ledgers
-- ---------------------------------------------------------------------------
-- Every change to a lot's reservation balance is an event. The lot's
-- allocated_g must always equal SUM(allocated_delta_g) of its events.
CREATE TABLE inventory_events (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  lot_id            uuid NOT NULL REFERENCES material_lots(id),
  event_type        text NOT NULL CHECK (event_type IN
                      ('listed','reserved','released','expired','scheduled','collected',
                       'skipped','received','processed','withdrawn','verification_upgraded',
                       'correction')),
  quantity_g        integer,
  allocated_delta_g integer NOT NULL DEFAULT 0,
  allocation_id     uuid REFERENCES allocations(id),
  actor_id          uuid REFERENCES users(id),
  reason            text,
  metadata          jsonb NOT NULL DEFAULT '{}',
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX inventory_events_lot_idx ON inventory_events (lot_id, id);

CREATE TABLE audit_log (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id    uuid REFERENCES users(id),
  action      text NOT NULL,
  entity_type text NOT NULL,
  entity_code text,
  details     jsonb NOT NULL DEFAULT '{}',
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_created_idx ON audit_log (created_at DESC);
CREATE INDEX audit_log_actor_idx ON audit_log (actor_id, created_at DESC);
