"""Transactional multi-source allocation and reservation.

Safety properties:
* The request row is locked (FOR UPDATE), so two clicks on "Allocate" for the
  same request run one after the other. The second call sees the first call's
  reservations and allocates nothing extra -> idempotent.
* Candidate lot rows are locked in id order, so two different requests that
  want the same lots queue up; the second one sees the reduced stock.
* The UPDATE re-checks available_g, and the lot_allocation_bounds CHECK
  constraint in PostgreSQL is a final backstop: a lot can never go negative.
* Every change to a lot's reserved quantity writes an inventory_events row.
"""
import math
from uuid import UUID

import psycopg

from ..config import settings
from ..errors import conflict, forbidden, not_found
from ..security import CurrentUser
from .audit import audit, inventory_event
from .matching import fetch_candidate_lots, plan_allocation, rank_lots

ACTIVE_ALLOCATION_STATUSES = ("reserved", "in_collection", "collected")
OPEN_REQUEST_STATUSES = ("open", "partially_matched")


def sufficiency_threshold(req: dict) -> int:
    """Minimum grams that count as 'enough' given the maker's tolerance."""
    return math.ceil(req["required_g"] * (100 - req["tolerance_pct"]) / 100)


def reservation_status(req: dict, allocated_g: int) -> str:
    if allocated_g <= 0:
        return "open"
    return "reserved" if allocated_g >= sufficiency_threshold(req) else "partially_matched"


def load_request(conn: psycopg.Connection, code: str, user: CurrentUser, *, lock: bool = False) -> dict:
    sql = "SELECT * FROM material_requests WHERE code = %s" + (" FOR UPDATE" if lock else "")
    req = conn.execute(sql, (code,)).fetchone()
    if req is None:
        raise not_found("Request not found")
    if not user.is_admin and req["maker_id"] != user.id:
        raise forbidden("This request belongs to another maker")
    return req


def allocate_request(conn: psycopg.Connection, code: str, user: CurrentUser) -> dict:
    with conn.transaction():
        req = load_request(conn, code, user, lock=True)
        if req["status"] == "cancelled":
            raise conflict("This request was cancelled")
        if req["status"] not in OPEN_REQUEST_STATUSES:
            # Already reserved or further along: repeat calls change nothing.
            return _result(req, req["allocated_g"], [], idempotent=True)

        remaining = req["required_g"] - req["allocated_g"]
        already = {
            r["lot_id"] for r in conn.execute(
                "SELECT lot_id FROM allocations WHERE request_id = %s AND status = ANY(%s)",
                (req["id"], list(ACTIVE_ALLOCATION_STATUSES)),
            ).fetchall()
        }
        lots = fetch_candidate_lots(conn, req, lock=True, exclude_lot_ids=already)
        ranked, _excluded = rank_lots(req, lots)
        plan = plan_allocation(ranked, remaining)

        created = []
        for ev, take in plan:
            updated = conn.execute(
                "UPDATE material_lots SET allocated_g = allocated_g + %s "
                "WHERE id = %s AND available_g >= %s RETURNING available_g",
                (take, ev.lot["id"], take),
            ).fetchone()
            if updated is None:  # cannot happen while we hold the row lock; defensive
                raise conflict("Stock changed during allocation, please retry")
            alloc = conn.execute(
                """INSERT INTO allocations (request_id, lot_id, allocated_g, score, explanation, reserved_until)
                   VALUES (%s, %s, %s, %s, %s, now() + make_interval(hours => %s))
                   RETURNING id, reserved_until""",
                (req["id"], ev.lot["id"], take, ev.score, ev.explanation, settings.reservation_hours),
            ).fetchone()
            inventory_event(conn, ev.lot["id"], "reserved", quantity_g=take, allocated_delta_g=take,
                            allocation_id=alloc["id"], actor_id=user.id,
                            metadata={"request": req["code"], "score": ev.score})
            created.append({
                "lot_code": ev.lot["code"], "allocated_g": take, "score": ev.score,
                "explanation": ev.explanation, "locality": ev.lot["locality"],
                "seller_category": ev.lot["seller_category"],
                "reserved_until": alloc["reserved_until"],
            })

        total = req["allocated_g"] + sum(c["allocated_g"] for c in created)
        status = reservation_status(req, total)
        conn.execute("UPDATE material_requests SET allocated_g = %s, status = %s WHERE id = %s",
                     (total, status, req["id"]))
        details = {"allocated_g": total, "required_g": req["required_g"],
                   "lots": [{"lot": c["lot_code"], "g": c["allocated_g"]} for c in created]}
        if created:
            audit(conn, user.id, "allocation.reserved", "request", req["code"], details)
        if status != "reserved":
            audit(conn, user.id, "allocation.insufficient", "request", req["code"],
                  {**details, "shortfall_g": req["required_g"] - total})
        req = {**req, "allocated_g": total, "status": status}
        return _result(req, total, created, idempotent=False)


def _result(req: dict, total: int, created: list[dict], *, idempotent: bool) -> dict:
    threshold = sufficiency_threshold(req)
    return {
        "request_code": req["code"],
        "status": req["status"],
        "required_g": req["required_g"],
        "allocated_g": total,
        "remaining_g": max(0, req["required_g"] - total),
        "sufficient": total >= threshold,
        "sufficiency_threshold_g": threshold,
        "new_allocations": created,
        "idempotent_repeat": idempotent,
    }


def release_allocation(conn: psycopg.Connection, alloc: dict, *, reason: str, actor_id: UUID | None,
                       expired: bool = False) -> None:
    """Return an allocation's grams to its lot and record why."""
    conn.execute("SELECT id FROM material_lots WHERE id = %s FOR UPDATE", (alloc["lot_id"],))
    conn.execute("UPDATE material_lots SET allocated_g = allocated_g - %s WHERE id = %s",
                 (alloc["allocated_g"], alloc["lot_id"]))
    conn.execute(
        "UPDATE allocations SET status = %s, released_at = now(), release_reason = %s WHERE id = %s",
        ("expired" if expired else "released", reason, alloc["id"]),
    )
    conn.execute("UPDATE material_requests SET allocated_g = allocated_g - %s WHERE id = %s",
                 (alloc["allocated_g"], alloc["request_id"]))
    inventory_event(conn, alloc["lot_id"], "expired" if expired else "released",
                    quantity_g=alloc["allocated_g"], allocated_delta_g=-alloc["allocated_g"],
                    allocation_id=alloc["id"], actor_id=actor_id, reason=reason)


def refresh_open_request_status(conn: psycopg.Connection, request_id: UUID) -> None:
    req = conn.execute("SELECT * FROM material_requests WHERE id = %s", (request_id,)).fetchone()
    if req["status"] in ("open", "partially_matched", "reserved"):
        conn.execute("UPDATE material_requests SET status = %s WHERE id = %s",
                     (reservation_status(req, req["allocated_g"]), request_id))


def expire_stale_reservations(conn: psycopg.Connection) -> int:
    """Release reservations whose hold period passed before a collection was scheduled."""
    with conn.transaction():
        rows = conn.execute(
            """SELECT a.* FROM allocations a
               WHERE a.status = 'reserved' AND a.reserved_until < now()
               ORDER BY a.lot_id FOR UPDATE SKIP LOCKED"""
        ).fetchall()
        # Lock requests before lots, the same order allocate_request uses; otherwise a
        # concurrent allocation (request -> lot) and this release (lot -> request) can deadlock.
        if rows:
            conn.execute("SELECT id FROM material_requests WHERE id = ANY(%s) ORDER BY id FOR UPDATE",
                         (list({a["request_id"] for a in rows}),))
        for alloc in rows:
            release_allocation(conn, alloc, reason="reservation hold period expired", actor_id=None, expired=True)
        for request_id in {a["request_id"] for a in rows}:
            refresh_open_request_status(conn, request_id)
        if rows:
            audit(conn, None, "allocation.expired", "allocation", None, {"count": len(rows)})
        return len(rows)


def cancel_request(conn: psycopg.Connection, code: str, user: CurrentUser) -> dict:
    with conn.transaction():
        req = load_request(conn, code, user, lock=True)
        if req["status"] == "cancelled":
            return {"request_code": code, "status": "cancelled", "released": 0}
        if req["status"] not in ("open", "partially_matched", "reserved", "collection_scheduled"):
            raise conflict("Pickup has already started; this request can no longer be cancelled")
        batch = conn.execute(
            "SELECT * FROM collection_batches WHERE request_id = %s AND status <> 'cancelled' FOR UPDATE",
            (req["id"],),
        ).fetchone()
        if batch:
            started = conn.execute(
                "SELECT count(*) AS n FROM collection_stops WHERE batch_id = %s AND status <> 'pending'",
                (batch["id"],),
            ).fetchone()["n"]
            if started or batch["status"] not in ("proposed", "assigned"):
                raise conflict("Pickup has already started; this request can no longer be cancelled")
            conn.execute("UPDATE collection_batches SET status = 'cancelled' WHERE id = %s", (batch["id"],))
            audit(conn, user.id, "batch.cancelled", "collection_batch", batch["code"], {"reason": "request cancelled"})
        allocs = conn.execute(
            "SELECT * FROM allocations WHERE request_id = %s AND status IN ('reserved','in_collection') ORDER BY lot_id",
            (req["id"],),
        ).fetchall()
        for alloc in allocs:
            release_allocation(conn, alloc, reason="request cancelled by maker", actor_id=user.id)
        conn.execute("UPDATE material_requests SET status = 'cancelled' WHERE id = %s", (req["id"],))
        audit(conn, user.id, "request.cancelled", "request", code, {"released_allocations": len(allocs)})
        return {"request_code": code, "status": "cancelled", "released": len(allocs)}
