"""Processing: the processor inspects received material and records, per input
lot, how much was usable, rejected (with reasons) and lost.

Mass balance is enforced for every input and for the batch:
    input_g = usable_g + rejected_g + loss_g
(also guaranteed by CHECK constraints in PostgreSQL). Completed records are
never silently edited: a correction is a separate, reasoned ledger event.
"""
import psycopg

from ..errors import bad_request, conflict, forbidden, not_found
from ..security import CurrentUser
from .allocation import sufficiency_threshold
from .audit import audit, inventory_event, upgrade_verification


def load_processing(conn: psycopg.Connection, code: str, *, lock: bool = False) -> dict:
    pb = conn.execute("SELECT * FROM processing_batches WHERE code = %s" + (" FOR UPDATE" if lock else ""),
                      (code,)).fetchone()
    if pb is None:
        raise not_found("Processing batch not found")
    return pb


def require_processor(user: CurrentUser, pb: dict) -> None:
    if user.is_admin:
        return
    if not user.can_operate("processor") or user.organisation_id != pb["organisation_id"]:
        raise forbidden("Only authorised processors of this organisation can record processing")


def processing_detail(conn: psycopg.Connection, pb: dict) -> dict:
    inputs = conn.execute(
        """SELECT pi.id, pi.input_g, pi.usable_g, pi.rejected_g, pi.loss_g, pi.rejection_reasons,
                  pi.verified_fabric, l.code AS lot_code, l.fabric_family AS declared_fabric, l.colour,
                  l.format, l.locality, l.verification, l.estimated_g, sp.category AS seller_category,
                  s.seq, s.planned_g, s.actual_g, s.received_g, s.received_condition, s.inspection_notes,
                  s.discrepancy_reason, s.receiving_discrepancy_reason
           FROM processing_inputs pi
           JOIN collection_stops s ON s.id = pi.stop_id
           JOIN material_lots l ON l.id = pi.lot_id
           JOIN seller_profiles sp ON sp.user_id = l.seller_id
           WHERE pi.processing_batch_id = %s ORDER BY s.seq""",
        (pb["id"],),
    ).fetchall()
    cb = conn.execute(
        """SELECT b.code, b.status, b.planned_g, r.code AS request_code, r.title AS request_title,
                  r.required_g, h.name AS hub_name, h.is_demo AS hub_is_demo
           FROM collection_batches b JOIN material_requests r ON r.id = b.request_id
           JOIN hubs h ON h.id = b.hub_id WHERE b.id = %s""",
        (pb["collection_batch_id"],),
    ).fetchone()
    used = conn.execute(
        "SELECT COALESCE(sum(material_used_g), 0)::int AS g FROM products WHERE processing_batch_id = %s "
        "AND status <> 'archived'", (pb["id"],)).fetchone()["g"]
    corrections = conn.execute(
        """SELECT e.created_at, e.reason, e.metadata, l.code AS lot_code FROM inventory_events e
           JOIN material_lots l ON l.id = e.lot_id
           WHERE e.event_type = 'correction' AND e.metadata->>'processing' = %s ORDER BY e.id""",
        (pb["code"],),
    ).fetchall()
    return {
        "code": pb["code"],
        "status": pb["status"],
        "input_g": pb["input_g"],
        "usable_g": pb["usable_g"],
        "rejected_g": pb["rejected_g"],
        "loss_g": pb["loss_g"],
        "verification_level": pb["verification_level"],
        "notes": pb["notes"],
        "created_at": pb["created_at"],
        "started_at": pb["started_at"],
        "completed_at": pb["completed_at"],
        "collection": cb,
        "inputs": [{**i, "id": str(i["id"])} for i in inputs],
        "material_used_by_products_g": used,
        "corrections": corrections,
    }


def start_processing(conn, code: str, user: CurrentUser) -> dict:
    pb = load_processing(conn, code, lock=True)
    require_processor(user, pb)
    if pb["status"] != "pending":
        raise conflict(f"Processing batch is already {pb['status']}")
    conn.execute("UPDATE processing_batches SET status = 'in_progress', started_at = now() WHERE id = %s", (pb["id"],))
    audit(conn, user.id, "processing.started", "processing_batch", code, {})
    return {"code": code, "status": "in_progress"}


def _validate_input(body, input_g: int) -> None:
    if body.usable_g + body.rejected_g + body.loss_g != input_g:
        raise bad_request(
            f"Mass balance failed for an input: {body.usable_g} usable + {body.rejected_g} rejected + "
            f"{body.loss_g} loss must equal the {input_g} g received at the hub")
    if body.rejected_g > 0 and not body.rejection_reasons:
        raise bad_request("Rejected material needs at least one rejection reason")


def _settle_request(conn, request_id, usable_g: int) -> str:
    """Mark the request fulfilled or partially fulfilled from the usable weight."""
    req = conn.execute("SELECT * FROM material_requests WHERE id = %s FOR UPDATE", (request_id,)).fetchone()
    status = "fulfilled" if usable_g >= sufficiency_threshold(req) else "partially_fulfilled"
    conn.execute("UPDATE material_requests SET status = %s WHERE id = %s", (status, request_id))
    return status


def complete_processing(conn, code: str, user: CurrentUser, inputs: list, notes: str | None) -> dict:
    pb = load_processing(conn, code, lock=True)
    require_processor(user, pb)
    if pb["status"] == "completed":
        raise conflict("Processing already completed; submit a correction instead")
    rows = {str(r["id"]): r for r in conn.execute(
        "SELECT * FROM processing_inputs WHERE processing_batch_id = %s FOR UPDATE", (pb["id"],)).fetchall()}
    submitted = {i.input_id: i for i in inputs}
    if set(submitted) != set(rows):
        raise bad_request("Provide exactly one result for every input lot in this batch")

    totals = {"usable_g": 0, "rejected_g": 0, "loss_g": 0}
    for input_id, body in submitted.items():
        row = rows[input_id]
        _validate_input(body, row["input_g"])
        conn.execute(
            """UPDATE processing_inputs SET usable_g = %s, rejected_g = %s, loss_g = %s,
                   rejection_reasons = %s, verified_fabric = %s WHERE id = %s""",
            (body.usable_g, body.rejected_g, body.loss_g, list(body.rejection_reasons), body.verified_fabric,
             row["id"]),
        )
        inventory_event(conn, row["lot_id"], "processed", quantity_g=body.usable_g, actor_id=user.id,
                        metadata={"processing": code, "input_g": row["input_g"], "usable_g": body.usable_g,
                                  "rejected_g": body.rejected_g, "loss_g": body.loss_g,
                                  "rejection_reasons": list(body.rejection_reasons),
                                  "verified_fabric": body.verified_fabric})
        upgrade_verification(conn, row["lot_id"], "processor_verified", user.id, "verified during processing")
        for k in totals:
            totals[k] += getattr(body, k)

    conn.execute(
        """UPDATE processing_batches SET status = 'completed', usable_g = %s, rejected_g = %s, loss_g = %s,
               verification_level = 'processor_verified', notes = %s, processor_id = %s,
               started_at = COALESCE(started_at, now()), completed_at = now() WHERE id = %s""",
        (totals["usable_g"], totals["rejected_g"], totals["loss_g"], notes, user.id, pb["id"]),
    )
    cb = conn.execute("UPDATE collection_batches SET status = 'completed', completed_at = now() WHERE id = %s "
                      "RETURNING request_id", (pb["collection_batch_id"],)).fetchone()
    req_status = _settle_request(conn, cb["request_id"], totals["usable_g"])
    audit(conn, user.id, "processing.completed", "processing_batch", code,
          {**totals, "input_g": pb["input_g"], "request_status": req_status})
    return {"code": code, "status": "completed", **totals, "input_g": pb["input_g"], "request_status": req_status}


def correct_processing(conn, code: str, user: CurrentUser, body) -> dict:
    pb = load_processing(conn, code, lock=True)
    require_processor(user, pb)
    if pb["status"] != "completed":
        raise conflict("Corrections apply to completed processing records only")
    row = conn.execute("SELECT * FROM processing_inputs WHERE id::text = %s AND processing_batch_id = %s FOR UPDATE",
                       (body.input_id, pb["id"])).fetchone()
    if row is None:
        raise not_found("Processing input not found")
    _validate_input(body, row["input_g"])
    new_usable_total = pb["usable_g"] - row["usable_g"] + body.usable_g
    used = conn.execute("SELECT COALESCE(sum(material_used_g), 0)::int AS g FROM products "
                        "WHERE processing_batch_id = %s AND status <> 'archived'", (pb["id"],)).fetchone()["g"]
    if new_usable_total < used:
        raise conflict(f"Products already use {used} g; usable total cannot drop to {new_usable_total} g")
    before = {k: row[k] for k in ("usable_g", "rejected_g", "loss_g")}
    before["rejection_reasons"] = list(row["rejection_reasons"])
    after = {"usable_g": body.usable_g, "rejected_g": body.rejected_g, "loss_g": body.loss_g,
             "rejection_reasons": list(body.rejection_reasons)}
    conn.execute(
        """UPDATE processing_inputs SET usable_g = %s, rejected_g = %s, loss_g = %s, rejection_reasons = %s,
               verified_fabric = COALESCE(%s, verified_fabric) WHERE id = %s""",
        (body.usable_g, body.rejected_g, body.loss_g, list(body.rejection_reasons), body.verified_fabric, row["id"]),
    )
    conn.execute(
        """UPDATE processing_batches pb SET
             usable_g = t.u, rejected_g = t.r, loss_g = t.l
           FROM (SELECT sum(usable_g)::int u, sum(rejected_g)::int r, sum(loss_g)::int l
                 FROM processing_inputs WHERE processing_batch_id = %s) t
           WHERE pb.id = %s""",
        (pb["id"], pb["id"]),
    )
    # A correction can move usable weight across the sufficiency threshold.
    request_id = conn.execute("SELECT request_id FROM collection_batches WHERE id = %s",
                              (pb["collection_batch_id"],)).fetchone()["request_id"]
    req_status = _settle_request(conn, request_id, new_usable_total)
    inventory_event(conn, row["lot_id"], "correction", actor_id=user.id, reason=body.reason,
                    metadata={"processing": code, "before": before, "after": after})
    audit(conn, user.id, "processing.corrected", "processing_batch", code,
          {"reason": body.reason, "before": before, "after": after, "request_status": req_status})
    return {"code": code, "corrected": True, "before": before, "after": after, "request_status": req_status}
