"""Deterministic, rule-based collector assignment.

For a collection batch we look at every collector of the organisation that
runs the destination hub and check, in order:
  1. account active and organisation approved
  2. collector marked available
  3. number of active batches below their maximum
  4. spare carrying capacity >= batch weight
  5. number of stops within their maximum
Eligible collectors are ranked by estimated route distance (their start point
-> stops -> hub, nearest-neighbour heuristic), then fewer active batches, then
more spare capacity. If nobody qualifies the batch stays 'proposed' with the
reasons recorded, and an admin can assign manually.
"""
from uuid import UUID

import psycopg
from psycopg.types.json import Jsonb

from ..errors import conflict, not_found
from ..security import CurrentUser
from .audit import audit
from .routing import nearest_neighbour_route

ACTIVE_BATCH_STATUSES = ("assigned", "in_progress", "collected")


def _batch_context(conn: psycopg.Connection, batch_id: UUID) -> tuple[dict, list[dict], dict]:
    batch = conn.execute("SELECT * FROM collection_batches WHERE id = %s FOR UPDATE", (batch_id,)).fetchone()
    if batch is None:
        raise not_found("Collection batch not found")
    stops = conn.execute(
        """SELECT s.id, s.seq, s.status, s.planned_g, l.pickup_lat AS lat, l.pickup_lng AS lng
           FROM collection_stops s JOIN material_lots l ON l.id = s.lot_id
           WHERE s.batch_id = %s ORDER BY s.seq""",
        (batch_id,),
    ).fetchall()
    hub = conn.execute("SELECT * FROM hubs WHERE id = %s", (batch["hub_id"],)).fetchone()
    return batch, stops, hub


def evaluate_collectors(conn: psycopg.Connection, batch: dict, stops: list[dict], hub: dict) -> list[dict]:
    rows = conn.execute(
        """
        SELECT c.*, u.display_name, u.status AS user_status, o.approval_status,
               COALESCE(act.n, 0) AS active_batches, COALESCE(act.load_g, 0) AS active_load_g
        FROM collectors c
        JOIN users u ON u.id = c.user_id
        JOIN user_roles r ON r.user_id = c.user_id AND r.role = 'collector'
        JOIN organisations o ON o.id = c.organisation_id
        LEFT JOIN LATERAL (
            SELECT count(*) AS n, sum(b.planned_g) AS load_g
            FROM collection_batches b
            WHERE b.collector_id = c.user_id AND b.status = ANY(%s) AND b.id <> %s
        ) act ON true
        WHERE c.organisation_id = %s
        ORDER BY c.user_id
        FOR UPDATE OF c
        """,
        (list(ACTIVE_BATCH_STATUSES), batch["id"], hub["organisation_id"]),
    ).fetchall()

    points = {str(s["id"]): (s["lat"], s["lng"]) for s in stops}
    candidates = []
    for c in rows:
        reasons = []
        spare = c["capacity_g"] - c["active_load_g"]
        if c["user_status"] != "active":
            reasons.append("account suspended")
        if c["approval_status"] != "approved":
            reasons.append("organisation not approved")
        if not c["is_available"]:
            reasons.append("marked unavailable")
        if c["active_batches"] >= c["max_active_batches"]:
            reasons.append(f"already has {c['active_batches']} active batches (max {c['max_active_batches']})")
        if spare < batch["planned_g"]:
            reasons.append(f"spare capacity {spare / 1000:.1f} kg < batch {batch['planned_g'] / 1000:.1f} kg")
        if len(stops) > c["max_stops"]:
            reasons.append(f"{len(stops)} stops exceeds max {c['max_stops']}")
        route = nearest_neighbour_route((c["start_lat"], c["start_lng"]), points, (hub["lat"], hub["lng"]))
        candidates.append({
            "collector_user_id": str(c["user_id"]),
            "display_name": c["display_name"],
            "is_demo": c["is_demo"],
            "capacity_g": c["capacity_g"],
            "active_load_g": c["active_load_g"],
            "active_batches": c["active_batches"],
            "max_stops": c["max_stops"],
            "route_distance_m": route.total_m,
            "route_order": route.order,
            "eligible": not reasons,
            "reasons": reasons,
            "_spare": spare,
        })
    candidates.sort(key=lambda x: (not x["eligible"], x["route_distance_m"], x["active_batches"],
                                   -x["_spare"], x["display_name"]))
    return candidates


def assign_collector(conn: psycopg.Connection, batch_id: UUID, actor: CurrentUser | None,
                     manual_user_id: str | None = None) -> dict:
    batch, stops, hub = _batch_context(conn, batch_id)
    if batch["status"] not in ("proposed", "assigned"):
        raise conflict("Collector can only be (re)assigned before pickups start")
    if any(s["status"] != "pending" for s in stops):
        raise conflict("Collector can only be (re)assigned before pickups start")

    candidates = evaluate_collectors(conn, batch, stops, hub)
    if manual_user_id:
        chosen = next((c for c in candidates if c["collector_user_id"] == manual_user_id), None)
        if chosen is None:
            raise conflict("That user is not a collector for the hub's organisation")
        if not chosen["eligible"]:
            raise conflict("Collector cannot take this batch: " + "; ".join(chosen["reasons"]))
    else:
        chosen = next((c for c in candidates if c["eligible"]), None)

    details = [{k: v for k, v in c.items() if not k.startswith("_") and k != "route_order"} for c in candidates]
    actor_id = actor.id if actor else None

    if chosen is None:
        why = "; ".join(f"{c['display_name']}: {', '.join(c['reasons'])}" for c in candidates) or "no collectors registered"
        note = f"No suitable collector available. {why}"
        conn.execute(
            """UPDATE collection_batches SET status = 'proposed', collector_id = NULL, assigned_at = NULL,
                   assignment_note = %s, assignment_details = %s WHERE id = %s""",
            (note, Jsonb(details), batch_id),
        )
        audit(conn, actor_id, "collector.unassigned", "collection_batch", batch["code"], {"note": note})
        return {"assigned": False, "note": note, "candidates": details}

    # Re-sequence stops in the chosen collector's suggested visiting order.
    for seq, stop_id in enumerate(chosen["route_order"], start=1):
        conn.execute("UPDATE collection_stops SET seq = %s WHERE id = %s", (seq, stop_id))

    note = (f"{'Manually assigned' if manual_user_id else 'Auto-assigned'} {chosen['display_name']}: "
            f"{chosen['route_distance_m'] / 1000:.1f} km estimated route, {len(stops)} stops, "
            f"{(chosen['active_load_g'] + batch['planned_g']) / 1000:.1f}/{chosen['capacity_g'] / 1000:.1f} kg load, "
            f"{chosen['active_batches']} other active batches.")
    conn.execute(
        """UPDATE collection_batches SET status = 'assigned', collector_id = %s, assigned_at = now(),
               route_distance_m = %s, assignment_note = %s, assignment_details = %s WHERE id = %s""",
        (chosen["collector_user_id"], chosen["route_distance_m"], note, Jsonb(details), batch_id),
    )
    audit(conn, actor_id, "collector.assigned", "collection_batch", batch["code"],
          {"collector": chosen["display_name"], "route_m": chosen["route_distance_m"],
           "manual": bool(manual_user_id)})
    return {"assigned": True, "note": note, "collector": chosen["display_name"], "candidates": details}
