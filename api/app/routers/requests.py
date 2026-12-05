"""Maker side: material requests, matching, allocation and tracking."""
import psycopg
from fastapi import APIRouter, Depends, HTTPException

from ..codes import new_code
from ..db import get_conn
from ..errors import bad_request
from ..schemas import RequestCreate
from ..security import CurrentUser, require_roles
from ..services.allocation import (
    allocate_request, cancel_request, expire_stale_reservations, load_request, sufficiency_threshold,
)
from ..services.audit import audit
from ..services.collection import batch_detail, create_collection_batch
from ..services.matching import preview_matches
from ..services.pricing import maker_estimate
from ..vocab import MIN_PICKUP_G, min_pickup_g

router = APIRouter(prefix="/api", tags=["maker"])
maker_only = require_roles("maker")

REQUEST_STATUSES = ("open", "partially_matched", "reserved", "collection_scheduled", "in_collection",
                    "processing", "fulfilled", "partially_fulfilled", "cancelled")


def insert_request(conn: psycopg.Connection, maker_id, body: RequestCreate, *, code: str | None = None,
                   is_demo: bool = False) -> dict:
    profile = conn.execute("SELECT maker_type FROM maker_profiles WHERE user_id = %s", (maker_id,)).fetchone()
    minimum = min_pickup_g(profile["maker_type"] if profile else None)
    if body.required_g < minimum:
        who = "NGOs" if minimum == MIN_PICKUP_G["ngo"] else "individual makers"
        raise bad_request(f"Request at least {minimum // 1000} kg: the collection partner picks up from "
                          f"{minimum // 1000} kg for {who}")
    row = conn.execute(
        """INSERT INTO material_requests (code, maker_id, title, intended_use, preferred_fabric, substitute_fabrics,
               preferred_colours, rejected_colours, preferred_formats, acceptable_conditions, required_g,
               tolerance_pct, min_dimension_cm, deadline, budget_note, is_demo)
           VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) RETURNING id, code""",
        (code or new_code("REQ"), maker_id, body.title, body.intended_use, body.preferred_fabric,
         list(body.substitute_fabrics), list(body.preferred_colours), list(body.rejected_colours),
         list(body.preferred_formats), list(dict.fromkeys(body.acceptable_conditions)), body.required_g,
         body.tolerance_pct, body.min_dimension_cm, body.deadline, body.budget_note, is_demo),
    ).fetchone()
    audit(conn, maker_id, "request.created", "request", row["code"],
          {"fabric": body.preferred_fabric, "required_g": body.required_g})
    return row


def schedule_if_ready(conn: psycopg.Connection, code: str, user: CurrentUser, *, allow_partial: bool = False) -> dict | None:
    """Automatically generate the collection batch once enough material is reserved."""
    req = conn.execute("SELECT id, status FROM material_requests WHERE code = %s", (code,)).fetchone()
    ready = req["status"] == "reserved" or (allow_partial and req["status"] == "partially_matched")
    if not ready:
        return None
    try:
        return create_collection_batch(conn, req["id"], user)
    except HTTPException as exc:
        return {"error": exc.detail}


@router.post("/requests", status_code=201)
def create_request(body: RequestCreate, user: CurrentUser = Depends(maker_only), conn=Depends(get_conn)):
    if not user.has("maker"):
        raise bad_request("Only maker accounts can create material requests")
    return {"code": insert_request(conn, user.id, body)["code"]}


@router.get("/requests")
def list_my_requests(status: str | None = None, user: CurrentUser = Depends(maker_only), conn=Depends(get_conn)):
    if status and status not in REQUEST_STATUSES:
        raise bad_request("Unknown status filter")
    return conn.execute(
        """SELECT r.code, r.title, r.intended_use, r.preferred_fabric, r.required_g, r.allocated_g, r.status,
                  r.deadline, r.created_at, r.is_demo, b.code AS batch_code, b.status AS batch_status
           FROM material_requests r
           LEFT JOIN collection_batches b ON b.request_id = r.id AND b.status <> 'cancelled'
           WHERE r.maker_id = %s AND (%s::text IS NULL OR r.status = %s)
           ORDER BY r.created_at DESC""",
        (user.id, status, status),
    ).fetchall()


@router.get("/requests/{code}")
def request_details(code: str, user: CurrentUser = Depends(maker_only), conn=Depends(get_conn)):
    req = load_request(conn, code, user)
    allocations = conn.execute(
        """SELECT l.code AS lot_code, l.fabric_family, l.colour, l.format, l.condition, l.locality,
                  l.verification, sp.category AS seller_category, a.allocated_g, a.score, a.explanation,
                  a.status, a.reserved_until, a.release_reason, a.created_at
           FROM allocations a JOIN material_lots l ON l.id = a.lot_id
           JOIN seller_profiles sp ON sp.user_id = l.seller_id
           WHERE a.request_id = %s ORDER BY a.created_at, a.score DESC""",
        (req["id"],),
    ).fetchall()
    batch = conn.execute("SELECT * FROM collection_batches WHERE request_id = %s AND status <> 'cancelled'",
                         (req["id"],)).fetchone()
    products = conn.execute(
        """SELECT p.code, p.title, p.status FROM products p JOIN processing_batches pb ON pb.id = p.processing_batch_id
           JOIN collection_batches b ON b.id = pb.collection_batch_id WHERE b.request_id = %s ORDER BY p.created_at""",
        (req["id"],),
    ).fetchall()
    public_req = {k: v for k, v in req.items() if k not in ("id", "maker_id")}
    return {
        "request": public_req,
        "sufficiency_threshold_g": sufficiency_threshold(req),
        "pricing": maker_estimate(req["required_g"]),
        "allocations": allocations,
        "batch": batch_detail(conn, batch, user) if batch else None,
        "products": products,
    }


@router.get("/requests/{code}/matches")
def request_matches(code: str, user: CurrentUser = Depends(maker_only), conn=Depends(get_conn)):
    req = load_request(conn, code, user)
    return preview_matches(conn, req)


@router.post("/requests/{code}/allocate")
def allocate(code: str, user: CurrentUser = Depends(maker_only), conn: psycopg.Connection = Depends(get_conn)):
    load_request(conn, code, user)  # ownership check before doing any work
    expire_stale_reservations(conn)
    conn.commit()
    result = allocate_request(conn, code, user)
    result["collection"] = schedule_if_ready(conn, code, user)
    return result


@router.post("/requests/{code}/schedule")
def schedule_partial(code: str, user: CurrentUser = Depends(maker_only), conn=Depends(get_conn)):
    """Maker chooses to proceed with a partial allocation."""
    load_request(conn, code, user)
    result = schedule_if_ready(conn, code, user, allow_partial=True)
    if result is None:
        raise bad_request("Nothing to schedule: reserve material first")
    if "error" in result:
        raise HTTPException(status_code=409, detail=result["error"])
    return result


@router.post("/requests/{code}/cancel")
def cancel(code: str, user: CurrentUser = Depends(maker_only), conn=Depends(get_conn)):
    return cancel_request(conn, code, user)


@router.get("/maker/summary")
def maker_summary(user: CurrentUser = Depends(maker_only), conn=Depends(get_conn)):
    counts = conn.execute(
        """SELECT
             count(*) FILTER (WHERE status IN ('open','partially_matched'))::int AS active_requests,
             count(*) FILTER (WHERE status IN ('reserved','collection_scheduled','in_collection','processing'))::int AS matched_requests,
             count(*) FILTER (WHERE status IN ('fulfilled','partially_fulfilled'))::int AS completed_requests,
             COALESCE(sum(allocated_g) FILTER (WHERE status IN ('partially_matched','reserved','collection_scheduled')), 0)::int AS reserved_g
           FROM material_requests WHERE maker_id = %s""",
        (user.id,),
    ).fetchone()
    weights = conn.execute(
        """SELECT COALESCE(sum(s.actual_g), 0)::int AS collected_g, COALESCE(sum(s.received_g), 0)::int AS received_g,
                  count(DISTINCT b.id) FILTER (WHERE b.status IN ('assigned','in_progress','proposed'))::int AS active_collections
           FROM collection_batches b JOIN material_requests r ON r.id = b.request_id
           LEFT JOIN collection_stops s ON s.batch_id = b.id
           WHERE r.maker_id = %s AND b.status <> 'cancelled'""",
        (user.id,),
    ).fetchone()
    usable = conn.execute(
        """SELECT COALESCE(sum(pb.usable_g), 0)::int AS g FROM processing_batches pb
           JOIN collection_batches b ON b.id = pb.collection_batch_id JOIN material_requests r ON r.id = b.request_id
           WHERE r.maker_id = %s AND pb.status = 'completed'""", (user.id,)).fetchone()["g"]
    products = conn.execute("SELECT count(*)::int AS n FROM products WHERE maker_id = %s", (user.id,)).fetchone()["n"]
    recent = conn.execute(
        "SELECT action, entity_code, details, created_at FROM audit_log WHERE actor_id = %s ORDER BY id DESC LIMIT 8",
        (user.id,)).fetchall()
    return {**counts, **weights, "usable_g": usable, "products": products, "recent_activity": recent}


@router.get("/maker/tracking")
def maker_tracking(user: CurrentUser = Depends(maker_only), conn=Depends(get_conn)):
    return conn.execute(
        """SELECT b.code AS batch_code, b.status, b.planned_g, b.created_at, r.code AS request_code, r.title,
                  (SELECT sum(actual_g) FROM collection_stops s WHERE s.batch_id = b.id)::int AS collected_g,
                  (SELECT sum(received_g) FROM collection_stops s WHERE s.batch_id = b.id)::int AS received_g,
                  (SELECT count(*) FROM collection_stops s WHERE s.batch_id = b.id)::int AS stops,
                  pb.code AS processing_code, pb.status AS processing_status, pb.usable_g
           FROM collection_batches b JOIN material_requests r ON r.id = b.request_id
           LEFT JOIN processing_batches pb ON pb.collection_batch_id = b.id
           WHERE r.maker_id = %s ORDER BY b.created_at DESC""",
        (user.id,),
    ).fetchall()
