"""Admin-initiated pickups and hub stock.

The demand-driven flow starts when a maker requests material. This is the supply-driven
counterpart for the month-end round: the admin selects listed lots and a collector and
activates a pickup batch. The lots are reserved under a "hub stock" request (owned by the
admin until claimed), so everything downstream (route, pickup weights, hub receiving,
processing, passport) reuses the same services and database rules as every other batch.
Once the material is at the hub, an NGO or individual maker claims it and becomes its owner.
"""
import psycopg

from ..codes import new_code
from ..errors import bad_request, conflict, forbidden, not_found
from ..security import CurrentUser
from ..vocab import min_pickup_g
from .audit import audit, inventory_event
from .collection import create_collection_batch
from .collector_assignment import assign_collector

MIN_HUB_PICKUP_G = 5000  # an NGO collection round is only worth the trip from 5 kg
AT_HUB_STATUSES = ("received", "completed")

CANDIDATES_SQL = """
SELECT l.id, l.code, l.fabric_family, l.fabric_other, l.colour, l.colour_other, l.format, l.format_other,
       l.condition, l.available_g, l.estimated_g, l.status, l.locality, l.pickup_address, l.pickup_lat AS lat,
       l.pickup_lng AS lng, l.pickup_availability, l.created_at, l.is_demo,
       u.display_name AS seller_name, u.phone AS seller_phone, sp.category AS seller_category
FROM material_lots l
JOIN users u ON u.id = l.seller_id AND u.status = 'active'
JOIN seller_profiles sp ON sp.user_id = l.seller_id
WHERE l.status IN ('available', 'partially_reserved') AND l.available_g > 0 AND l.condition <> 'contaminated'
"""


def pickup_candidates(conn: psycopg.Connection) -> list[dict]:
    """Lots waiting at homes and shops, with the private pickup details the admin needs to plan a round."""
    rows = conn.execute(CANDIDATES_SQL + " ORDER BY l.created_at").fetchall()
    return [{k: v for k, v in r.items() if k != "id"} for r in rows]


def activate_pickup(conn: psycopg.Connection, admin: CurrentUser, lot_codes: list[str],
                    collector_user_id: str | None) -> dict:
    codes = sorted(set(lot_codes))
    with conn.transaction():
        # Lock in id order, the same order allocation uses, so this cannot deadlock with a maker's reservation.
        lots = conn.execute(CANDIDATES_SQL + " AND l.code = ANY(%s) ORDER BY l.id FOR UPDATE OF l",
                            (codes,)).fetchall()
        if len(lots) != len(codes):
            raise conflict("Some selected lots are no longer waiting for pickup; refresh and try again")
        total = sum(l["available_g"] for l in lots)
        if total < MIN_HUB_PICKUP_G:
            raise bad_request(f"Select at least {MIN_HUB_PICKUP_G // 1000} kg; {total / 1000:g} kg is selected")

        fabrics = [l["fabric_family"] for l in lots if l["fabric_family"] != "other"]
        main_fabric = max(set(fabrics), key=fabrics.count) if fabrics else "mixed"
        req = conn.execute(
            """INSERT INTO material_requests (code, maker_id, title, intended_use, preferred_fabric, required_g,
                   tolerance_pct, acceptable_conditions, allocated_g, status, is_hub_stock)
               VALUES (%s, %s, %s, %s, %s, %s, 0, %s, %s, 'reserved', true) RETURNING id, code""",
            (new_code("REQ"), admin.id, f"Hub stock pickup · {len(lots)} sources",
             "Month-end pickup into hub stock, to be claimed by an NGO or maker", main_fabric, total,
             ["clean_dry", "dusty", "stained", "damaged", "wet", "unknown"], total),
        ).fetchone()
        for lot in lots:
            take = lot["available_g"]
            conn.execute("UPDATE material_lots SET allocated_g = allocated_g + %s WHERE id = %s", (take, lot["id"]))
            alloc = conn.execute(
                """INSERT INTO allocations (request_id, lot_id, allocated_g, score, explanation)
                   VALUES (%s, %s, %s, 100, 'Selected by the admin for the month-end hub pickup') RETURNING id""",
                (req["id"], lot["id"], take),
            ).fetchone()
            inventory_event(conn, lot["id"], "reserved", quantity_g=take, allocated_delta_g=take,
                            allocation_id=alloc["id"], actor_id=admin.id,
                            metadata={"request": req["code"], "hub_stock": True})
        audit(conn, admin.id, "hub_pickup.activated", "request", req["code"],
              {"lots": codes, "total_g": total, "collector": collector_user_id})

        batch = create_collection_batch(conn, req["id"], admin)
        if not collector_user_id and not batch["assignment"]["assigned"]:
            # Refuse rather than leave every selected lot reserved by a batch nobody can collect.
            raise conflict("No collector can take this round in one trip. Select fewer lots or kilograms, or free "
                           "up a collector. " + batch["assignment"]["note"])
        if collector_user_id:  # the admin picked a collector instead of the automatic choice
            batch_id = conn.execute("SELECT id FROM collection_batches WHERE code = %s",
                                    (batch["batch_code"],)).fetchone()["id"]
            chosen = assign_collector(conn, batch_id, admin, manual_user_id=collector_user_id)
            batch["assignment"] = {k: v for k, v in chosen.items() if k != "candidates"}
        return {"request_code": req["code"], "total_g": total, **batch}


def hub_stock(conn: psycopg.Connection, user_id) -> list[dict]:
    """Admin pickups and who holds them. Unclaimed stock at the hub can be claimed by a maker."""
    return conn.execute(
        """SELECT r.code AS request_code, r.title, r.required_g AS planned_g, r.claimed_at,
                  b.code AS batch_code, b.status AS batch_status, b.received_at,
                  (SELECT sum(s.received_g) FROM collection_stops s WHERE s.batch_id = b.id)::int AS received_g,
                  pb.code AS processing_code, pb.status AS processing_status, pb.usable_g,
                  (SELECT array_agg(DISTINCT l.fabric_family::text) FROM collection_stops s  -- ::text: domain arrays arrive as strings
                     JOIN material_lots l ON l.id = s.lot_id WHERE s.batch_id = b.id AND s.status = 'collected')
                    AS fabrics,
                  (SELECT count(*) FROM collection_stops s WHERE s.batch_id = b.id AND s.status = 'collected')::int
                    AS sources,
                  CASE WHEN r.claimed_at IS NULL THEN NULL
                       ELSE COALESCE(mp.organisation_name, u.display_name) END AS claimed_by,
                  (r.claimed_at IS NOT NULL AND r.maker_id = %s) AS claimed_by_me
           FROM material_requests r
           JOIN collection_batches b ON b.request_id = r.id AND b.status <> 'cancelled'
           LEFT JOIN processing_batches pb ON pb.collection_batch_id = b.id
           JOIN users u ON u.id = r.maker_id
           LEFT JOIN maker_profiles mp ON mp.user_id = r.maker_id
           WHERE r.is_hub_stock
           ORDER BY (r.claimed_at IS NOT NULL), b.created_at DESC""",
        (user_id,),
    ).fetchall()


def claim(conn: psycopg.Connection, user: CurrentUser, request_code: str) -> dict:
    req = conn.execute("SELECT * FROM material_requests WHERE code = %s AND is_hub_stock FOR UPDATE",
                       (request_code,)).fetchone()
    if req is None:
        raise not_found("Hub stock not found")
    if req["claimed_at"] is not None:
        raise conflict("Another maker has already claimed this stock")
    if not user.has("maker"):
        raise forbidden("Only NGO and individual maker accounts can claim hub stock")
    batch = conn.execute("SELECT status FROM collection_batches WHERE request_id = %s AND status <> 'cancelled'",
                         (req["id"],)).fetchone()
    if batch is None or batch["status"] not in AT_HUB_STATUSES:
        raise conflict("This stock has not reached the hub yet; it can be claimed once the hub has received it")
    profile = conn.execute("SELECT maker_type FROM maker_profiles WHERE user_id = %s", (user.id,)).fetchone()
    minimum = min_pickup_g(profile["maker_type"] if profile else None)
    if req["required_g"] < minimum:
        raise conflict(f"Your account collects from {minimum // 1000} kg; this stock is smaller")
    conn.execute("UPDATE material_requests SET maker_id = %s, claimed_at = now() WHERE id = %s", (user.id, req["id"]))
    audit(conn, user.id, "hub_stock.claimed", "request", request_code, {"planned_g": req["required_g"]})
    return {"request_code": request_code, "claimed": True}
