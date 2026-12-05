"""Collection batches: creation from a request's reservations, pickup and hub
receiving transitions.

Weights are separate recorded facts and are never overwritten:
  lot.estimated_g (supplier) -> stop.planned_g (allocated) -> stop.actual_g
  (collector) -> stop.received_g (hub) -> processing usable/rejected/loss.
"""
from uuid import UUID

import psycopg

from ..codes import new_code
from ..errors import bad_request, conflict, forbidden, not_found
from ..security import CurrentUser
from ..vocab import min_pickup_g
from .allocation import release_allocation
from .audit import audit, inventory_event, upgrade_verification
from .collector_assignment import assign_collector
from .routing import ROUTE_LABEL, haversine_m, nearest_neighbour_route

DISCREPANCY_TOLERANCE = 0.05  # a reason is required when weights differ by more than 5%


# ---------------------------------------------------------------------------
# Batch creation
# ---------------------------------------------------------------------------
def choose_hub(conn: psycopg.Connection, points: list[tuple[float, float]]) -> dict | None:
    hubs = conn.execute(
        """SELECT h.* FROM hubs h JOIN organisations o ON o.id = h.organisation_id
           WHERE o.approval_status = 'approved' ORDER BY h.created_at, h.id"""
    ).fetchall()
    if not hubs:
        return None
    centroid = (sum(p[0] for p in points) / len(points), sum(p[1] for p in points) / len(points))
    return min(hubs, key=lambda h: haversine_m(centroid, (h["lat"], h["lng"])))


def create_collection_batch(conn: psycopg.Connection, request_id: UUID, actor: CurrentUser,
                            code: str | None = None) -> dict:
    with conn.transaction():
        req = conn.execute("SELECT * FROM material_requests WHERE id = %s FOR UPDATE", (request_id,)).fetchone()
        if req["status"] not in ("reserved", "partially_matched"):
            raise conflict(f"Cannot schedule collection for a request in status '{req['status']}'")
        if conn.execute("SELECT 1 FROM collection_batches WHERE request_id = %s AND status <> 'cancelled'",
                        (request_id,)).fetchone():
            raise conflict("A collection batch already exists for this request")
        allocs = conn.execute(
            """SELECT a.id, a.lot_id, a.allocated_g, l.code AS lot_code, l.pickup_lat, l.pickup_lng
               FROM allocations a JOIN material_lots l ON l.id = a.lot_id
               WHERE a.request_id = %s AND a.status = 'reserved' ORDER BY a.created_at, l.code""",
            (request_id,),
        ).fetchall()
        if not allocs:
            raise bad_request("No reserved material to collect yet")
        hub = choose_hub(conn, [(a["pickup_lat"], a["pickup_lng"]) for a in allocs])
        if hub is None:
            raise conflict("No approved collection hub is available yet")

        planned = sum(a["allocated_g"] for a in allocs)
        maker = conn.execute("SELECT maker_type FROM maker_profiles WHERE user_id = %s", (req["maker_id"],)).fetchone()
        minimum = min_pickup_g(maker["maker_type"] if maker else None)
        if planned < minimum:
            raise conflict(f"A pickup needs at least {minimum / 1000:g} kg; {planned / 1000:g} kg is reserved. "
                           "Reserve more material before scheduling.")
        batch = conn.execute(
            """INSERT INTO collection_batches (code, request_id, organisation_id, hub_id, planned_g)
               VALUES (%s, %s, %s, %s, %s) RETURNING id, code""",
            (code or new_code("COL"), request_id, hub["organisation_id"], hub["id"], planned),
        ).fetchone()
        # Provisional order from the hub; re-sequenced from the collector's start when assigned.
        route = nearest_neighbour_route((hub["lat"], hub["lng"]),
                                        {str(a["id"]): (a["pickup_lat"], a["pickup_lng"]) for a in allocs},
                                        (hub["lat"], hub["lng"]))
        by_id = {str(a["id"]): a for a in allocs}
        for seq, alloc_id in enumerate(route.order, start=1):
            a = by_id[alloc_id]
            conn.execute(
                "INSERT INTO collection_stops (batch_id, allocation_id, lot_id, seq, planned_g) VALUES (%s, %s, %s, %s, %s)",
                (batch["id"], a["id"], a["lot_id"], seq, a["allocated_g"]),
            )
            conn.execute("UPDATE allocations SET status = 'in_collection', reserved_until = NULL WHERE id = %s",
                         (a["id"],))
            inventory_event(conn, a["lot_id"], "scheduled", quantity_g=a["allocated_g"], allocation_id=a["id"],
                            actor_id=actor.id, metadata={"batch": batch["code"]})
        conn.execute("UPDATE material_requests SET status = 'collection_scheduled' WHERE id = %s", (request_id,))
        audit(conn, actor.id, "batch.created", "collection_batch", batch["code"],
              {"request": req["code"], "planned_g": planned, "stops": len(allocs), "hub": hub["name"]})
        assignment = assign_collector(conn, batch["id"], actor)
        return {"batch_code": batch["code"], "planned_g": planned, "stops": len(allocs),
                "hub": hub["name"], "assignment": {k: v for k, v in assignment.items() if k != "candidates"}}


# ---------------------------------------------------------------------------
# Access helpers
# ---------------------------------------------------------------------------
def load_batch(conn: psycopg.Connection, code: str, *, lock: bool = False) -> dict:
    batch = conn.execute("SELECT * FROM collection_batches WHERE code = %s" + (" FOR UPDATE" if lock else ""),
                         (code,)).fetchone()
    if batch is None:
        raise not_found("Collection batch not found")
    return batch


def can_view_ops(user: CurrentUser, batch: dict) -> bool:
    """Who may see private pickup details (addresses, phone numbers)."""
    if user.is_admin:
        return True
    if user.can_operate("collector") and batch["collector_id"] == user.id:
        return True
    return (user.organisation_id == batch["organisation_id"]
            and (user.can_operate("ngo") or user.can_operate("processor")))


def require_assigned_collector(user: CurrentUser, batch: dict) -> None:
    if user.is_admin:
        return
    if not user.can_operate("collector") or batch["collector_id"] != user.id:
        raise forbidden("Only the collector assigned to this batch can update its pickups")


def require_hub_staff(user: CurrentUser, batch: dict) -> None:
    if user.is_admin:
        return
    if user.organisation_id != batch["organisation_id"] or not (
            user.can_operate("ngo") or user.can_operate("processor")):
        raise forbidden("Only authorised staff of the destination hub can record receiving")
    if batch["collector_id"] == user.id:
        raise forbidden("Separation of duties: the collector of a batch cannot confirm its own hub receipt")


def _load_stop(conn: psycopg.Connection, batch: dict, stop_id: str) -> dict:
    try:
        UUID(stop_id)
    except ValueError:
        raise not_found("Stop not found")
    stop = conn.execute("SELECT * FROM collection_stops WHERE id = %s AND batch_id = %s FOR UPDATE",
                        (stop_id, batch["id"])).fetchone()
    if stop is None:
        raise not_found("Stop not found")
    return stop


def _mark_started(conn: psycopg.Connection, batch: dict) -> None:
    if batch["status"] == "assigned":
        conn.execute("UPDATE collection_batches SET status = 'in_progress' WHERE id = %s", (batch["id"],))
        conn.execute("UPDATE material_requests SET status = 'in_collection' WHERE id = %s", (batch["request_id"],))


def _after_pickup_update(conn: psycopg.Connection, batch: dict) -> str:
    counts = conn.execute(
        """SELECT count(*) FILTER (WHERE status IN ('pending','arrived')) AS open,
                  count(*) FILTER (WHERE status = 'collected') AS collected
           FROM collection_stops WHERE batch_id = %s""",
        (batch["id"],),
    ).fetchone()
    if counts["open"] > 0:
        return "in_progress"
    if counts["collected"] == 0:
        # Every stop was skipped: nothing to bring to the hub. Request goes back to matching.
        conn.execute("UPDATE collection_batches SET status = 'cancelled' WHERE id = %s", (batch["id"],))
        conn.execute("UPDATE material_requests SET status = 'open' WHERE id = %s AND allocated_g = 0",
                     (batch["request_id"],))
        audit(conn, None, "batch.cancelled", "collection_batch", batch["code"], {"reason": "all stops skipped"})
        return "cancelled"
    conn.execute("UPDATE collection_batches SET status = 'collected', collected_at = now() WHERE id = %s",
                 (batch["id"],))
    return "collected"


def _check_pickup_open(batch: dict, stop: dict) -> None:
    if batch["status"] not in ("assigned", "in_progress"):
        raise conflict(f"Batch is '{batch['status']}', pickups cannot be updated")
    if stop["status"] not in ("pending", "arrived"):
        raise conflict(f"Stop is already {stop['status']}")


# ---------------------------------------------------------------------------
# Pickup transitions (assigned collector only)
# ---------------------------------------------------------------------------
def arrive_stop(conn, code: str, stop_id: str, user: CurrentUser) -> dict:
    batch = load_batch(conn, code, lock=True)
    require_assigned_collector(user, batch)
    stop = _load_stop(conn, batch, stop_id)
    _check_pickup_open(batch, stop)
    if stop["status"] != "pending":
        raise conflict("Stop already marked as arrived")
    conn.execute("UPDATE collection_stops SET status = 'arrived', arrived_at = now() WHERE id = %s", (stop["id"],))
    _mark_started(conn, batch)
    audit(conn, user.id, "pickup.arrived", "collection_batch", code, {"seq": stop["seq"]})
    return {"stop_id": str(stop["id"]), "status": "arrived"}


def collect_stop(conn, code: str, stop_id: str, user: CurrentUser, actual_g: int, observed_condition: str,
                 discrepancy_reason: str | None) -> dict:
    batch = load_batch(conn, code, lock=True)
    require_assigned_collector(user, batch)
    stop = _load_stop(conn, batch, stop_id)
    _check_pickup_open(batch, stop)
    planned = stop["planned_g"]
    if actual_g > planned * 2:
        raise bad_request(f"Actual weight {actual_g} g is more than double the planned {planned} g; please re-weigh")
    if abs(actual_g - planned) > planned * DISCREPANCY_TOLERANCE and not (discrepancy_reason or "").strip():
        raise bad_request("Collected weight differs from planned by more than 5%; a discrepancy reason is required")

    conn.execute(
        """UPDATE collection_stops SET status = 'collected', actual_g = %s, observed_condition = %s,
               discrepancy_reason = %s, collected_at = now(), arrived_at = COALESCE(arrived_at, now())
           WHERE id = %s""",
        (actual_g, observed_condition, discrepancy_reason, stop["id"]),
    )
    conn.execute("UPDATE allocations SET status = 'collected' WHERE id = %s", (stop["allocation_id"],))
    inventory_event(conn, stop["lot_id"], "collected", quantity_g=actual_g, allocation_id=stop["allocation_id"],
                    actor_id=user.id, reason=discrepancy_reason,
                    metadata={"batch": code, "planned_g": planned, "difference_g": actual_g - planned,
                              "observed_condition": observed_condition})
    upgrade_verification(conn, stop["lot_id"], "collector_inspected", user.id, "inspected at pickup")
    # A lot is 'collected' once nothing is left available and nothing else is waiting for pickup.
    conn.execute(
        """UPDATE material_lots l SET status = 'collected'
           WHERE l.id = %s AND l.available_g = 0 AND NOT EXISTS (
             SELECT 1 FROM allocations a WHERE a.lot_id = l.id AND a.status IN ('reserved','in_collection'))""",
        (stop["lot_id"],),
    )
    _mark_started(conn, batch)
    batch_status = _after_pickup_update(conn, batch)
    audit(conn, user.id, "pickup.collected", "collection_batch", code,
          {"seq": stop["seq"], "planned_g": planned, "actual_g": actual_g})
    return {"stop_id": str(stop["id"]), "status": "collected", "batch_status": batch_status}


def skip_stop(conn, code: str, stop_id: str, user: CurrentUser, reason: str) -> dict:
    batch = load_batch(conn, code, lock=True)
    require_assigned_collector(user, batch)
    stop = _load_stop(conn, batch, stop_id)
    _check_pickup_open(batch, stop)
    conn.execute("UPDATE collection_stops SET status = 'skipped', skip_reason = %s WHERE id = %s",
                 (reason, stop["id"]))
    alloc = conn.execute("SELECT * FROM allocations WHERE id = %s FOR UPDATE", (stop["allocation_id"],)).fetchone()
    release_allocation(conn, alloc, reason=f"pickup skipped: {reason}", actor_id=user.id)
    _mark_started(conn, batch)
    batch_status = _after_pickup_update(conn, batch)
    audit(conn, user.id, "pickup.skipped", "collection_batch", code, {"seq": stop["seq"], "reason": reason})
    return {"stop_id": str(stop["id"]), "status": "skipped", "batch_status": batch_status}


def set_evidence_photo(conn, code: str, stop_id: str, user: CurrentUser, path: str) -> dict:
    batch = load_batch(conn, code, lock=True)
    require_assigned_collector(user, batch)
    stop = _load_stop(conn, batch, stop_id)
    conn.execute("UPDATE collection_stops SET evidence_photo = %s WHERE id = %s", (path, stop["id"]))
    audit(conn, user.id, "pickup.evidence", "collection_batch", code, {"seq": stop["seq"]})
    return {"stop_id": str(stop["id"]), "evidence_photo": path}


# ---------------------------------------------------------------------------
# Hub receiving (authorised hub staff, not the batch's collector)
# ---------------------------------------------------------------------------
def receive_stop(conn, code: str, stop_id: str, user: CurrentUser, received_g: int, received_condition: str,
                 discrepancy_reason: str | None, inspection_notes: str | None) -> dict:
    batch = load_batch(conn, code, lock=True)
    require_hub_staff(user, batch)
    if batch["status"] not in ("in_progress", "collected"):
        raise conflict(f"Batch is '{batch['status']}', receiving is not open")
    stop = _load_stop(conn, batch, stop_id)
    if stop["status"] != "collected":
        raise conflict("Only collected stops can be received at the hub")
    if stop["received_g"] is not None:
        raise conflict("Receipt already recorded for this stop")
    actual = stop["actual_g"]
    if received_g > actual * 1.2:
        raise bad_request(f"Received {received_g} g is far above the collected {actual} g; please re-weigh")
    if abs(received_g - actual) > actual * DISCREPANCY_TOLERANCE and not (discrepancy_reason or "").strip():
        raise bad_request("Received weight differs from collected by more than 5%; a discrepancy reason is required")
    conn.execute(
        """UPDATE collection_stops SET received_g = %s, received_condition = %s,
               receiving_discrepancy_reason = %s, inspection_notes = %s, received_by = %s, received_at = now()
           WHERE id = %s""",
        (received_g, received_condition, discrepancy_reason, inspection_notes, user.id, stop["id"]),
    )
    inventory_event(conn, stop["lot_id"], "received", quantity_g=received_g, allocation_id=stop["allocation_id"],
                    actor_id=user.id, reason=discrepancy_reason,
                    metadata={"batch": code, "collected_g": actual, "difference_g": received_g - actual,
                              "condition": received_condition})
    upgrade_verification(conn, stop["lot_id"], "collector_inspected", user.id, "inspected at hub")
    audit(conn, user.id, "hub.received", "collection_batch", code,
          {"seq": stop["seq"], "collected_g": actual, "received_g": received_g})
    return {"stop_id": str(stop["id"]), "received_g": received_g}


def finalize_receiving(conn, code: str, user: CurrentUser, processing_code: str | None = None) -> dict:
    batch = load_batch(conn, code, lock=True)
    require_hub_staff(user, batch)
    if batch["status"] != "collected":
        raise conflict("All pickups must be collected or skipped before receiving can be finalised")
    stops = conn.execute("SELECT * FROM collection_stops WHERE batch_id = %s ORDER BY seq", (batch["id"],)).fetchall()
    collected = [s for s in stops if s["status"] == "collected"]
    missing = [s["seq"] for s in collected if s["received_g"] is None]
    if missing:
        raise conflict(f"Record hub receipt for stop(s) {', '.join(map(str, missing))} first")
    total = sum(s["received_g"] for s in collected)
    pb = conn.execute(
        """INSERT INTO processing_batches (code, collection_batch_id, organisation_id, input_g)
           VALUES (%s, %s, %s, %s) RETURNING id, code""",
        (processing_code or new_code("PRC"), batch["id"], batch["organisation_id"], total),
    ).fetchone()
    for s in collected:
        conn.execute(
            "INSERT INTO processing_inputs (processing_batch_id, stop_id, lot_id, input_g) VALUES (%s, %s, %s, %s)",
            (pb["id"], s["id"], s["lot_id"], s["received_g"]),
        )
    conn.execute("UPDATE collection_batches SET status = 'received', received_at = now() WHERE id = %s",
                 (batch["id"],))
    conn.execute("UPDATE material_requests SET status = 'processing' WHERE id = %s", (batch["request_id"],))
    audit(conn, user.id, "hub.finalised", "collection_batch", code, {"received_g": total, "processing": pb["code"]})
    return {"batch_code": code, "status": "received", "received_g": total, "processing_code": pb["code"]}


# ---------------------------------------------------------------------------
# Read models
# ---------------------------------------------------------------------------
STOP_SQL = """
SELECT s.*, l.code AS lot_code, l.fabric_family, l.colour, l.format, l.condition AS declared_condition,
       l.estimated_g, l.locality, l.verification, l.pickup_address, l.pickup_lat, l.pickup_lng,
       l.pickup_availability, l.notes AS lot_notes, l.is_demo AS lot_is_demo,
       sp.category AS seller_category, u.display_name AS seller_name, u.phone AS seller_phone,
       pi.usable_g, pi.rejected_g, pi.loss_g
FROM collection_stops s
JOIN material_lots l ON l.id = s.lot_id
JOIN users u ON u.id = l.seller_id
JOIN seller_profiles sp ON sp.user_id = l.seller_id
LEFT JOIN processing_inputs pi ON pi.stop_id = s.id
WHERE s.batch_id = %s
ORDER BY s.seq
"""

PUBLIC_STOP_FIELDS = ("seq", "status", "lot_code", "fabric_family", "colour", "format", "locality",
                      "seller_category", "verification", "planned_g", "actual_g", "received_g",
                      "usable_g", "rejected_g", "loss_g", "discrepancy_reason", "skip_reason",
                      "collected_at", "received_at")
OPS_STOP_FIELDS = PUBLIC_STOP_FIELDS + (
    "id", "declared_condition", "estimated_g", "observed_condition", "evidence_photo", "arrived_at",
    "received_condition", "receiving_discrepancy_reason", "inspection_notes", "pickup_address",
    "pickup_lat", "pickup_lng", "pickup_availability", "lot_notes", "seller_name", "seller_phone", "lot_is_demo")


def _totals(stops: list[dict]) -> dict:
    collected = [s for s in stops if s["status"] == "collected"]

    def total(key):
        vals = [s[key] for s in collected if s[key] is not None]
        return sum(vals) if vals else None

    return {
        "planned_g": sum(s["planned_g"] for s in stops),
        "collected_g": total("actual_g"),
        "received_g": total("received_g"),
        "usable_g": total("usable_g"),
        "rejected_g": total("rejected_g"),
        "loss_g": total("loss_g"),
        "stops_total": len(stops),
        "stops_collected": len(collected),
        "stops_skipped": sum(1 for s in stops if s["status"] == "skipped"),
        "stops_received": sum(1 for s in collected if s["received_g"] is not None),
    }


def batch_detail(conn: psycopg.Connection, batch: dict, user: CurrentUser) -> dict:
    ops = can_view_ops(user, batch)
    if not ops:
        req = conn.execute("SELECT maker_id FROM material_requests WHERE id = %s", (batch["request_id"],)).fetchone()
        if req["maker_id"] != user.id:
            raise forbidden("You cannot view this collection batch")
    stops = conn.execute(STOP_SQL, (batch["id"],)).fetchall()
    hub = conn.execute("SELECT name, locality, lat, lng, is_demo FROM hubs WHERE id = %s", (batch["hub_id"],)).fetchone()
    collector = None
    if batch["collector_id"]:
        collector = conn.execute(
            """SELECT u.display_name, c.is_demo, c.start_lat, c.start_lng, c.capacity_g
               FROM collectors c JOIN users u ON u.id = c.user_id WHERE c.user_id = %s""",
            (batch["collector_id"],),
        ).fetchone()
    req = conn.execute("SELECT code, title, intended_use, required_g FROM material_requests WHERE id = %s",
                       (batch["request_id"],)).fetchone()
    pb = conn.execute("SELECT code, status, usable_g, rejected_g, loss_g FROM processing_batches "
                      "WHERE collection_batch_id = %s", (batch["id"],)).fetchone()

    result = {
        "code": batch["code"],
        "status": batch["status"],
        "planned_g": batch["planned_g"],
        "created_at": batch["created_at"],
        "assigned_at": batch["assigned_at"],
        "collected_at": batch["collected_at"],
        "received_at": batch["received_at"],
        "completed_at": batch["completed_at"],
        "request": req,
        "processing": pb,
        "hub": {"name": hub["name"], "locality": hub["locality"], "is_demo": hub["is_demo"]},
        "collector": ({"display_name": collector["display_name"] if ops else
                       ("Demo collector" if collector["is_demo"] else "Assigned collector"),
                       "is_demo": collector["is_demo"]} if collector else None),
        "totals": _totals(stops),
        "can_view_private": ops,
    }
    fields = OPS_STOP_FIELDS if ops else PUBLIC_STOP_FIELDS
    result["stops"] = [{k: (str(s[k]) if k == "id" else s[k]) for k in fields} for s in stops]

    if ops:
        result["hub"].update({"lat": hub["lat"], "lng": hub["lng"]})
        result["assignment_note"] = batch["assignment_note"]
        result["route"] = _route_view(stops, hub, collector, batch)
        result["permissions"] = {
            "can_pickup": user.is_admin or (user.can_operate("collector") and batch["collector_id"] == user.id),
            "can_receive": _is_hub_staff(user, batch),
        }
    if user.is_admin:
        result["assignment_details"] = batch["assignment_details"]
    return result


def _is_hub_staff(user: CurrentUser, batch: dict) -> bool:
    try:
        require_hub_staff(user, batch)
        return True
    except Exception:
        return False


def _route_view(stops: list[dict], hub: dict, collector: dict | None, batch: dict) -> dict:
    start = (collector["start_lat"], collector["start_lng"]) if collector else (hub["lat"], hub["lng"])
    points = [start] + [(s["pickup_lat"], s["pickup_lng"]) for s in stops] + [(hub["lat"], hub["lng"])]
    legs = [round(haversine_m(points[i], points[i + 1])) for i in range(len(points) - 1)]
    return {
        "label": ROUTE_LABEL,
        "start": {"lat": start[0], "lng": start[1], "kind": "collector_start" if collector else "hub"},
        "legs_m": legs,
        "total_m": sum(legs),
        "note": "Straight-line distances; not an optimal or road-network route.",
    }
