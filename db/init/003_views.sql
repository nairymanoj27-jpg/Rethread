-- Views.

-- PUBLIC PASSPORT VIEW
-- The public passport API queries ONLY this view. It deliberately contains no
-- supplier names, phone numbers, addresses, coordinates, private notes,
-- internal user IDs or collector personal details. Sources are described at
-- locality + supplier-category level only.
CREATE VIEW public_product_passport AS
SELECT
  p.code                 AS product_code,
  p.title,
  p.product_type,
  p.description,
  p.care_instructions,
  p.photo_path,
  p.quantity,
  p.material_used_g,
  p.is_demo,
  p.created_at,
  p.published_at,
  mp.maker_type,
  r.intended_use,
  pb.code                AS processing_code,
  pb.verification_level  AS processing_verification,
  pb.input_g             AS processing_input_g,
  pb.usable_g,
  pb.rejected_g,
  pb.loss_g,
  pb.started_at          AS processing_started_at,
  pb.completed_at        AS processing_completed_at,
  cb.code                AS collection_code,
  cb.created_at          AS collection_scheduled_at,
  cb.assigned_at         AS collection_assigned_at,
  cb.collected_at        AS collection_collected_at,
  cb.received_at         AS hub_received_at,
  COALESCE(c.is_demo, false) AS collector_is_demo,
  h.name                 AS hub_name,
  h.locality             AS hub_locality,
  h.is_demo              AS hub_is_demo,
  o.name                 AS organisation_name,
  o.is_demo              AS organisation_is_demo,
  src.source_count,
  src.allocated_g,
  src.collected_g,
  src.received_g,
  src.fabric_families,
  src.verification_levels,
  src.sources
FROM products p
JOIN processing_batches pb ON pb.id = p.processing_batch_id
JOIN collection_batches cb ON cb.id = pb.collection_batch_id
JOIN material_requests r   ON r.id = cb.request_id
JOIN hubs h                ON h.id = cb.hub_id
JOIN organisations o       ON o.id = cb.organisation_id
LEFT JOIN maker_profiles mp ON mp.user_id = p.maker_id
LEFT JOIN collectors c      ON c.user_id = cb.collector_id
LEFT JOIN LATERAL (
  SELECT
    count(*)::int                                   AS source_count,
    COALESCE(sum(s.planned_g), 0)::int              AS allocated_g,
    COALESCE(sum(s.actual_g), 0)::int               AS collected_g,
    COALESCE(sum(s.received_g), 0)::int             AS received_g,
    array_agg(DISTINCT COALESCE(pi.verified_fabric, l.fabric_family)::text) AS fabric_families,
    array_agg(DISTINCT l.verification::text)        AS verification_levels,
    jsonb_agg(jsonb_build_object(
      'source_label',     'Source ' || s.seq,
      'seller_category',  sp.category,
      'locality',         l.locality,
      'declared_fabric',  l.fabric_family,
      'verified_fabric',  pi.verified_fabric,
      'colour',           l.colour,
      'format',           l.format,
      'verification',     l.verification,
      'allocated_g',      s.planned_g,
      'collected_g',      s.actual_g,
      'received_g',       s.received_g,
      'usable_g',         pi.usable_g,
      'rejected_g',       pi.rejected_g,
      'is_demo',          l.is_demo
    ) ORDER BY s.seq)                                AS sources
  FROM collection_stops s
  JOIN material_lots l          ON l.id = s.lot_id
  LEFT JOIN seller_profiles sp  ON sp.user_id = l.seller_id
  LEFT JOIN processing_inputs pi ON pi.stop_id = s.id
  WHERE s.batch_id = cb.id AND s.status = 'collected'
) src ON true
WHERE p.status = 'published';

-- INVENTORY RECONCILIATION VIEW
-- For every lot, compares the stored allocated_g with (a) the sum of the
-- append-only ledger deltas and (b) the sum of active allocations.
-- Any row where these differ indicates a bookkeeping defect.
CREATE VIEW lot_inventory_reconciliation AS
SELECT
  l.id,
  l.code,
  l.estimated_g,
  l.allocated_g,
  COALESCE(ev.ledger_g, 0)::int  AS ledger_allocated_g,
  COALESCE(al.active_g, 0)::int  AS active_allocations_g,
  (l.allocated_g = COALESCE(ev.ledger_g, 0) AND l.allocated_g = COALESCE(al.active_g, 0)) AS consistent
FROM material_lots l
LEFT JOIN (SELECT lot_id, sum(allocated_delta_g) AS ledger_g FROM inventory_events GROUP BY lot_id) ev
  ON ev.lot_id = l.id
LEFT JOIN (SELECT lot_id, sum(allocated_g) AS active_g FROM allocations
           WHERE status IN ('reserved','in_collection','collected') GROUP BY lot_id) al
  ON al.lot_id = l.id;
