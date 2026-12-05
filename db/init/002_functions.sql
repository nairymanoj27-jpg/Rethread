-- Server-side functions and triggers.

-- Append-only protection for ledgers. TRUNCATE (used only by the admin demo
-- reset) does not fire row-level triggers.
CREATE FUNCTION forbid_ledger_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only; record a new correction event instead', TG_TABLE_NAME
    USING ERRCODE = 'check_violation';
END $$;

CREATE TRIGGER inventory_events_append_only
  BEFORE UPDATE OR DELETE ON inventory_events
  FOR EACH ROW EXECUTE FUNCTION forbid_ledger_mutation();

CREATE TRIGGER audit_log_append_only
  BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION forbid_ledger_mutation();

-- Keeps a lot's reservation status consistent with its allocated quantity.
-- Terminal or manual statuses (collected, withdrawn, expired, rejected) are left alone.
CREATE FUNCTION sync_lot_status() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status IN ('available','partially_reserved','reserved') THEN
    NEW.status := CASE
      WHEN NEW.allocated_g = 0 THEN 'available'
      WHEN NEW.allocated_g < NEW.estimated_g THEN 'partially_reserved'
      ELSE 'reserved'
    END;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;

CREATE TRIGGER material_lots_sync_status
  BEFORE INSERT OR UPDATE ON material_lots
  FOR EACH ROW EXECUTE FUNCTION sync_lot_status();

CREATE FUNCTION touch_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

CREATE TRIGGER material_requests_touch
  BEFORE UPDATE ON material_requests
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

-- Great-circle distance in metres (Haversine). Used for reporting; the Python
-- routing service uses the same formula.
CREATE FUNCTION haversine_m(lat1 double precision, lng1 double precision,
                            lat2 double precision, lng2 double precision)
RETURNS double precision
LANGUAGE sql IMMUTABLE AS $$
  SELECT 2 * 6371000 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
  ))
$$;
