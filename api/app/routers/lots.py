"""Seller side: material lots, inventory and collection tracking."""
import os

import psycopg
from fastapi import APIRouter, Depends, File, UploadFile

from ..codes import new_code
from ..db import get_conn
from ..errors import bad_request, conflict, forbidden, not_found
from ..schemas import LotCreate
from ..security import CurrentUser, require_roles
from ..services.audit import audit, inventory_event
from ..services.pricing import inr, rate_card
from ..services.uploads import resolve, save_image

router = APIRouter(prefix="/api", tags=["seller"])
seller_only = require_roles("seller")

LOT_STATUSES = ("available", "partially_reserved", "reserved", "collected", "withdrawn", "expired", "rejected")


def insert_lot(conn: psycopg.Connection, seller_id, body: LotCreate, actor_id, *, code: str | None = None,
               is_demo: bool = False) -> dict:
    profile = conn.execute("SELECT * FROM seller_profiles WHERE user_id = %s", (seller_id,)).fetchone()
    if profile is None:
        raise bad_request("Only accounts with a seller profile can list material")
    lot = conn.execute(
        """INSERT INTO material_lots (code, seller_id, fabric_family, colour, format, condition, estimated_g,
               piece_count, min_dimension_cm, pickup_address, locality, pickup_lat, pickup_lng,
               pickup_availability, available_until, notes, is_demo, fabric_other, colour_other, format_other)
           VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) RETURNING id, code""",
        (code or new_code("LOT"), seller_id, body.fabric_family, body.colour, body.format, body.condition,
         body.estimated_g, body.piece_count, body.min_dimension_cm,
         body.pickup_address or profile["address_line"], body.locality or profile["locality"],
         body.pickup_lat if body.pickup_lat is not None else profile["lat"],
         body.pickup_lng if body.pickup_lng is not None else profile["lng"],
         body.pickup_availability or profile["availability"], body.available_until, body.notes, is_demo,
         body.fabric_other, body.colour_other, body.format_other),
    ).fetchone()
    inventory_event(conn, lot["id"], "listed", quantity_g=body.estimated_g, actor_id=actor_id,
                    metadata={"declared_fabric": body.fabric_family, "condition": body.condition})
    audit(conn, actor_id, "lot.created", "lot", lot["code"],
          {"fabric": body.fabric_family, "estimated_g": body.estimated_g})
    return lot


def _own_lot(conn: psycopg.Connection, code: str, user: CurrentUser, lock: bool = False) -> dict:
    lot = conn.execute("SELECT * FROM material_lots WHERE code = %s" + (" FOR UPDATE" if lock else ""),
                       (code,)).fetchone()
    if lot is None:
        raise not_found("Lot not found")
    if not user.is_admin and lot["seller_id"] != user.id:
        raise forbidden("This lot belongs to another seller")
    return lot


@router.post("/lots", status_code=201)
def create_lot(body: LotCreate, user: CurrentUser = Depends(seller_only), conn=Depends(get_conn)):
    lot = insert_lot(conn, user.id, body, user.id)
    return {"code": lot["code"]}


@router.get("/lots")
def list_my_lots(status: str | None = None, user: CurrentUser = Depends(seller_only), conn=Depends(get_conn)):
    if status and status not in LOT_STATUSES:
        raise bad_request("Unknown status filter")
    return conn.execute(
        """SELECT code, fabric_family, colour, format, condition, estimated_g, allocated_g, available_g,
                  fabric_other, colour_other, format_other,
                  piece_count, locality, status, verification, photo_paths, created_at, is_demo,
                  (SELECT COALESCE(sum(s.actual_g), 0) FROM collection_stops s
                    WHERE s.lot_id = l.id AND s.status = 'collected')::int AS collected_g
           FROM material_lots l WHERE seller_id = %s AND (%s::text IS NULL OR status = %s)
           ORDER BY created_at DESC""",
        (user.id, status, status),
    ).fetchall()


@router.get("/lots/{code}")
def lot_details(code: str, user: CurrentUser = Depends(seller_only), conn=Depends(get_conn)):
    lot = _own_lot(conn, code, user)
    allocations = conn.execute(
        """SELECT r.code AS request_code, r.intended_use, a.allocated_g, a.status, a.created_at, a.reserved_until,
                  a.release_reason, b.code AS batch_code, b.status AS batch_status, s.actual_g, s.status AS stop_status
           FROM allocations a JOIN material_requests r ON r.id = a.request_id
           LEFT JOIN collection_stops s ON s.allocation_id = a.id
           LEFT JOIN collection_batches b ON b.id = s.batch_id
           WHERE a.lot_id = %s ORDER BY a.created_at""",
        (lot["id"],),
    ).fetchall()
    events = conn.execute(
        "SELECT event_type, quantity_g, allocated_delta_g, reason, metadata, created_at FROM inventory_events "
        "WHERE lot_id = %s ORDER BY id", (lot["id"],)).fetchall()
    lot = {k: v for k, v in lot.items() if k not in ("id", "seller_id")}
    return {"lot": lot, "allocations": allocations, "events": events,
            "can_withdraw": lot["allocated_g"] == 0 and lot["status"] == "available"}


@router.post("/lots/{code}/withdraw")
def withdraw_lot(code: str, user: CurrentUser = Depends(seller_only), conn=Depends(get_conn)):
    lot = _own_lot(conn, code, user, lock=True)
    if lot["status"] == "withdrawn":
        return {"code": code, "status": "withdrawn"}
    if lot["allocated_g"] > 0 or lot["status"] != "available":
        raise conflict("This lot has active allocations or has been collected and cannot be withdrawn")
    conn.execute("UPDATE material_lots SET status = 'withdrawn' WHERE id = %s", (lot["id"],))
    inventory_event(conn, lot["id"], "withdrawn", quantity_g=lot["estimated_g"], actor_id=user.id,
                    reason="withdrawn by seller")
    audit(conn, user.id, "lot.withdrawn", "lot", code, {})
    return {"code": code, "status": "withdrawn"}


@router.post("/lots/{code}/photos")
def upload_lot_photo(code: str, file: UploadFile = File(...), user: CurrentUser = Depends(seller_only),
                     conn=Depends(get_conn)):
    lot = _own_lot(conn, code, user, lock=True)
    if len(lot["photo_paths"]) >= 5:
        raise bad_request("A lot can have at most 5 photos")
    name = save_image(file)
    conn.execute("UPDATE material_lots SET photo_paths = array_append(photo_paths, %s) WHERE id = %s",
                 (name, lot["id"]))
    return {"code": code, "photo": name}


@router.delete("/lots/{code}/photos/{name}")
def delete_lot_photo(code: str, name: str, user: CurrentUser = Depends(seller_only), conn=Depends(get_conn)):
    lot = _own_lot(conn, code, user, lock=True)
    if name not in lot["photo_paths"]:
        raise not_found("Photo not found on this lot")
    conn.execute("UPDATE material_lots SET photo_paths = array_remove(photo_paths, %s) WHERE id = %s",
                 (name, lot["id"]))
    audit(conn, user.id, "lot.photo_deleted", "lot", code, {})
    # The file goes after the row; a missing file (e.g. data copied from another laptop) is fine.
    path = resolve(name)
    if path:
        try:
            os.remove(path)
        except OSError:
            pass
    return {"code": code, "photo_paths": [p for p in lot["photo_paths"] if p != name]}


@router.get("/seller/summary")
def seller_summary(user: CurrentUser = Depends(seller_only), conn=Depends(get_conn)):
    totals = conn.execute(
        """SELECT count(*)::int AS lots,
                  COALESCE(sum(available_g) FILTER (WHERE status IN ('available','partially_reserved')), 0)::int AS available_g,
                  COALESCE(sum(allocated_g) FILTER (WHERE status IN ('partially_reserved','reserved')), 0)::int AS reserved_g
           FROM material_lots WHERE seller_id = %s AND status <> 'withdrawn'""",
        (user.id,),
    ).fetchone()
    collected = conn.execute(
        """SELECT COALESCE(sum(s.actual_g), 0)::int AS g FROM collection_stops s
           JOIN material_lots l ON l.id = s.lot_id WHERE l.seller_id = %s AND s.status = 'collected'""",
        (user.id,),
    ).fetchone()["g"]
    active = conn.execute(
        """SELECT count(*)::int AS n FROM collection_stops s JOIN material_lots l ON l.id = s.lot_id
           JOIN collection_batches b ON b.id = s.batch_id
           WHERE l.seller_id = %s AND s.status IN ('pending','arrived') AND b.status IN ('proposed','assigned','in_progress')""",
        (user.id,),
    ).fetchone()["n"]
    recent = conn.execute(
        """SELECT e.event_type, e.quantity_g, e.reason, e.created_at, l.code AS lot_code
           FROM inventory_events e JOIN material_lots l ON l.id = e.lot_id
           WHERE l.seller_id = %s ORDER BY e.id DESC LIMIT 10""",
        (user.id,),
    ).fetchall()
    return {**totals, "collected_g": collected, "active_collections": active, "recent_activity": recent}


@router.get("/seller/earnings")
def seller_earnings(user: CurrentUser = Depends(seller_only), conn=Depends(get_conn)):
    """Payout per collected pickup. Confirmed once the hub records the weight;
    until then the doorstep weight gives an estimate."""
    rows = conn.execute(
        """SELECT b.code AS batch_code, l.code AS lot_code, l.fabric_family, s.actual_g, s.received_g,
                  s.collected_at, s.received_at
           FROM collection_stops s JOIN material_lots l ON l.id = s.lot_id
           JOIN collection_batches b ON b.id = s.batch_id
           WHERE l.seller_id = %s AND s.status = 'collected' ORDER BY s.collected_at DESC""",
        (user.id,),
    ).fetchall()
    payouts = []
    for r in rows:
        confirmed = r["received_g"] is not None
        payouts.append({**r, "state": "confirmed" if confirmed else "pending",
                        "amount_inr": inr(r["received_g"] if confirmed else r["actual_g"], "supplier")})
    return {
        "confirmed_inr": sum(p["amount_inr"] for p in payouts if p["state"] == "confirmed"),
        "pending_inr": sum(p["amount_inr"] for p in payouts if p["state"] == "pending"),
        "payouts": payouts,
        **rate_card(),
    }


@router.get("/seller/collections")
def seller_collections(user: CurrentUser = Depends(seller_only), conn=Depends(get_conn)):
    return conn.execute(
        """SELECT b.code AS batch_code, b.status AS batch_status, b.created_at AS scheduled_at,
                  l.code AS lot_code, l.fabric_family, s.planned_g, s.status AS pickup_status, s.actual_g,
                  s.collected_at, s.skip_reason, h.name AS hub_name, h.is_demo AS hub_is_demo,
                  CASE WHEN c.is_demo THEN 'Demo collector' ELSE u.display_name END AS collector_label
           FROM collection_stops s
           JOIN collection_batches b ON b.id = s.batch_id
           JOIN material_lots l ON l.id = s.lot_id
           JOIN hubs h ON h.id = b.hub_id
           LEFT JOIN users u ON u.id = b.collector_id
           LEFT JOIN collectors c ON c.user_id = b.collector_id
           WHERE l.seller_id = %s ORDER BY b.created_at DESC, s.seq""",
        (user.id,),
    ).fetchall()
