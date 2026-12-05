"""Deterministic demonstration data.

Everything created here is FICTIONAL and flagged is_demo = true: people,
organisations, hubs, phone numbers and addresses. Locations are approximate
points in west Bengaluru around a fictional demo hub.

Running the seed twice produces identical IDs and codes (uuid5 + seeded RNG),
so a signed-in admin stays signed in after a demo reset.

Usage:  python -m app.seed --reset
"""
import argparse
import random
import uuid
from datetime import date, timedelta

import psycopg
from psycopg.rows import dict_row

from .codes import new_code
from .schemas import CollectBody, LotCreate, ProcessingInputBody, ProductCreate, ReceiveBody, RequestCreate
from .security import hash_password, load_user

DEMO_PASSWORD = "demo1234"
NS = uuid.UUID("5d9f0b8e-2f1c-4c56-9a43-7e1d2b6c0a11")
TABLES = ("audit_log, inventory_events, products, processing_inputs, processing_batches, collection_stops, "
          "collection_batches, allocations, material_requests, material_lots, collectors, hubs, maker_profiles, "
          "seller_profiles, user_roles, users, organisations")

_hash_cache: dict[str, str] = {}


def _pw() -> str:
    if DEMO_PASSWORD not in _hash_cache:
        _hash_cache[DEMO_PASSWORD] = hash_password(DEMO_PASSWORD)
    return _hash_cache[DEMO_PASSWORD]


def uid(name: str) -> uuid.UUID:
    return uuid.uuid5(NS, name)


HUB = {"name": "Demo Hub Ã¢â‚¬â€œ Vijayanagar (fictional)", "lat": 12.9716, "lng": 77.5330, "locality": "Vijayanagar"}

# Exactly seven demo accounts:
#   admin, tailor, household, ngo1 (collection partner + hub + processor),
#   ngo2 (upcycling NGO acting as the buyer/maker), collector1, collector2.
SELLERS = [
    # username, display name, category, locality, address, lat, lng
    ("household", "Asha (Demo household)", "household", "Rajajinagar",
     "Demo house 12 (fictional), Rajajinagar", 12.9915, 77.5520),
    ("tailor", "Ravi Tailors (Demo tailoring shop)", "tailoring_shop", "Basaveshwaranagar",
     "Demo shop 4 (fictional), Basaveshwaranagar", 12.9890, 77.5370),
]

# The tailor also has a second workroom, so the 5 kg demo still combines three pickup points.
TAILOR_WORKROOM = {"pickup_address": "Demo workroom 7 (fictional), Chandra Layout", "locality": "Chandra Layout",
                   "pickup_lat": 12.9600, "pickup_lng": 77.5230}

# seller, fabric, colour, format, condition, grams, pieces, min_dim_cm, note, pickup override
LOTS = [
    ("household", "cotton", "blue", "medium_patch", "clean_dry", 2000, 40, 15, "Source A in the demo script", None),
    ("tailor", "cotton", "red", "small_patch", "clean_dry", 1000, 60, 10, "Source B in the demo script", None),
    ("tailor", "cotton", "blue", "large_patch", "clean_dry", 2000, 25, 25, "Source C in the demo script (workroom)",
     TAILOR_WORKROOM),
    ("tailor", "cotton", "green", "medium_patch", "clean_dry", 3000, 50, 15, "Eligible but lower colour score", None),
    ("household", "cotton", "blue", "small_patch", "stained", 1500, 30, 8, "Excluded: stained", None),
    ("household", "cotton", "white", "mixed_pieces", "wet", 900, None, None, "Excluded: wet", None),
    ("tailor", "linen", "beige", "medium_patch", "clean_dry", 1200, 20, 20, None, None),
    ("tailor", "polyester", "printed", "strip", "clean_dry", 2500, None, 5, None, None),
    ("tailor", "silk", "pink", "trim", "clean_dry", 800, None, 3, None, None),
    ("household", "denim", "blue", "large_patch", "clean_dry", 1500, 12, 30, "Used by the pre-completed demo journey", None),
    ("tailor", "denim", "navy", "medium_patch", "clean_dry", 1200, 20, 15, "Used by the pre-completed demo journey", None),
]

COLLECTORS = [
    # username, name, start lat, start lng, capacity g, max stops, available
    ("collector1", "Arjun (Demo collector 1)", 12.9750, 77.5400, 20000, 8, True),
    ("collector2", "Sana (Demo collector 2)", 12.9560, 77.5080, 4000, 6, True),
]


def _user(conn, username: str, name: str, roles: list[str], org_id=None, phone: str | None = None) -> uuid.UUID:
    user_id = uid(username)
    conn.execute(
        """INSERT INTO users (id, username, password_hash, display_name, phone, organisation_id, is_demo)
           VALUES (%s, %s, %s, %s, %s, %s, true)""",
        (user_id, username, _pw(), name, phone, org_id),
    )
    for role in roles:
        conn.execute("INSERT INTO user_roles (user_id, role) VALUES (%s, %s)", (user_id, role))
    return user_id


def reset_and_seed(conn: psycopg.Connection) -> dict:
    rng = random.Random(2026)
    conn.execute(f"TRUNCATE {TABLES} RESTART IDENTITY CASCADE")

    # --- NGO 1: collection partner with the demo hub -------------------------
    org = uid("org.demo-hub-collective")
    conn.execute(
        """INSERT INTO organisations (id, name, category, contact_person, phone, operating_area, collection_capacity_kg,
               collectors_count, hub_details, approval_status, reviewed_at, is_demo)
           VALUES (%s, 'Demo Hub Collective (fictional NGO 1)', 'ngo', 'Nandini (Demo)', '+91-90000-00100',
                   'West Bengaluru (demo area)', 200, 2, 'One demo hub in Vijayanagar', 'approved', now(), true)""",
        (org,),
    )
    conn.execute(
        """INSERT INTO hubs (id, organisation_id, name, address_line, locality, lat, lng, is_demo)
           VALUES (%s, %s, %s, 'Demo hub address (fictional), Vijayanagar', %s, %s, %s, true)""",
        (uid("hub.vijayanagar"), org, HUB["name"], HUB["locality"], HUB["lat"], HUB["lng"]),
    )

    # --- People ---------------------------------------------------------------
    _user(conn, "admin", "Demo Admin", ["admin"])
    for i, (username, name, category, locality, address, lat, lng) in enumerate(SELLERS, start=1):
        user_id = _user(conn, username, name, ["seller"], phone=f"+91-90000-{i:05d}")
        conn.execute(
            """INSERT INTO seller_profiles (user_id, category, locality, address_line, lat, lng, availability)
               VALUES (%s, %s, %s, %s, %s, %s, 'Weekdays 10:00-17:00 (demo)')""",
            (user_id, category, locality, address, lat, lng),
        )
    # NGO 1 coordinates collection, runs the hub and processes material.
    _user(conn, "ngo1", "Nandini Ã‚Â· Demo Hub Collective (NGO 1)", ["ngo", "processor"], org_id=org,
          phone="+91-90000-00101")
    # NGO 2 is an upcycling NGO: it requests material and makes products.
    ngo2 = _user(conn, "ngo2", "GreenStitch Upcycling (Demo NGO 2)", ["maker"], phone="+91-90000-00300")
    conn.execute(
        """INSERT INTO maker_profiles (user_id, maker_type, organisation_name, locality, product_interests,
               preferred_fabrics) VALUES (%s, 'ngo', 'GreenStitch Upcycling Collective (fictional NGO 2)',
               'Vijayanagar', %s, %s)""",
        (ngo2, ["patchwork bags", "pouches", "hair accessories"], ["cotton", "denim"]),
    )
    for username, name, lat, lng, cap, stops, available in COLLECTORS:
        user_id = _user(conn, username, name, ["collector"], org_id=org, phone="+91-90000-00110")
        conn.execute(
            """INSERT INTO collectors (user_id, organisation_id, start_lat, start_lng, capacity_g, max_stops,
                   is_available, vehicle, is_demo) VALUES (%s, %s, %s, %s, %s, %s, %s, 'Demo cargo e-bike', true)""",
            (user_id, org, lat, lng, cap, stops, available),
        )

    # --- Lots -----------------------------------------------------------------
    from .routers.lots import insert_lot
    lot_codes = []
    for seller, fabric, colour, fmt, cond, grams, pieces, dim, note, pickup in LOTS:
        body = LotCreate(fabric_family=fabric, colour=colour, format=fmt, condition=cond, estimated_g=grams,
                         piece_count=pieces, min_dimension_cm=dim, notes=note,
                         available_until=date.today() + timedelta(days=30), **(pickup or {}))
        lot = insert_lot(conn, uid(seller), body, uid(seller), code=new_code("LOT", rng), is_demo=True)
        lot_codes.append(lot["code"])

    journey = _seed_completed_journey(conn, rng)
    return {"users": conn.execute("SELECT count(*) AS n FROM users").fetchone()["n"],
            "lots": len(lot_codes), "demo_product": journey}


def _seed_completed_journey(conn: psycopg.Connection, rng: random.Random) -> str:
    """A finished denim journey so product browsing and the passport have content
    before the live demo, and as a fallback if the live demo is interrupted."""
    from .routers.requests import insert_request, schedule_if_ready
    from .services import collection, processing
    from .services.allocation import allocate_request
    from .services.products import create_product

    maker = load_user(conn, uid("ngo2"))
    hub_staff = load_user(conn, uid("ngo1"))
    processor = load_user(conn, uid("ngo1"))

    req = insert_request(conn, maker.id, RequestCreate(
        title="Denim pouch batch (demo history)", intended_use="Patchwork denim pouches",
        preferred_fabric="denim", required_g=2500, acceptable_conditions=["clean_dry"]),
        code=new_code("REQ", rng), is_demo=True)
    allocate_request(conn, req["code"], maker)
    sched = schedule_if_ready(conn, req["code"], maker)
    batch = collection.load_batch(conn, sched["batch_code"])
    collector = load_user(conn, batch["collector_id"])
    stops = conn.execute("SELECT id, planned_g FROM collection_stops WHERE batch_id = %s ORDER BY seq",
                         (batch["id"],)).fetchall()
    for s in stops:
        actual = s["planned_g"] - 40 if s["planned_g"] > 1200 else s["planned_g"]
        b = CollectBody(actual_g=actual, observed_condition="clean_dry",
                        discrepancy_reason=None if actual == s["planned_g"] else "Supplier estimate slightly high")
        collection.collect_stop(conn, batch["code"], str(s["id"]), collector, b.actual_g, b.observed_condition,
                                b.discrepancy_reason)
    for s in conn.execute("SELECT id, actual_g FROM collection_stops WHERE batch_id = %s ORDER BY seq",
                          (batch["id"],)).fetchall():
        r = ReceiveBody(received_g=s["actual_g"] - 10, received_condition="clean_dry",
                        inspection_notes="Dry, sorted by size (demo)")
        collection.receive_stop(conn, batch["code"], str(s["id"]), hub_staff, r.received_g, r.received_condition,
                                None, r.inspection_notes)
    fin = collection.finalize_receiving(conn, batch["code"], hub_staff, processing_code=new_code("PRC", rng))
    pb = processing.load_processing(conn, fin["processing_code"])
    inputs = []
    for row in conn.execute("SELECT id, input_g FROM processing_inputs WHERE processing_batch_id = %s ORDER BY id",
                            (pb["id"],)).fetchall():
        rejected, loss = 120, 30
        inputs.append(ProcessingInputBody(input_id=str(row["id"]), usable_g=row["input_g"] - rejected - loss,
                                          rejected_g=rejected, loss_g=loss, rejection_reasons=["too_small"],
                                          verified_fabric="denim"))
    processing.complete_processing(conn, pb["code"], processor, inputs, "Demo history: trimmed seams and hems")
    product = create_product(conn, maker, ProductCreate(
        processing_code=pb["code"], title="Patchwork Denim Pouch (demo)", product_type="pouch",
        description="Zip pouch made from recovered denim offcuts. Demonstration product.",
        care_instructions="Hand wash cold, dry flat.", quantity=6, material_used_g=900),
        code=new_code("PDB", rng), is_demo=True)
    # Spread the historical milestones over the past week so the passport timeline reads naturally.
    conn.execute(
        """UPDATE collection_batches SET created_at = now() - interval '6 days', assigned_at = now() - interval '6 days',
               collected_at = now() - interval '5 days', received_at = now() - interval '5 days',
               completed_at = now() - interval '3 days' WHERE id = %s""", (batch["id"],))
    conn.execute(
        """UPDATE processing_batches SET created_at = now() - interval '5 days', started_at = now() - interval '4 days',
               completed_at = now() - interval '3 days' WHERE id = %s""", (pb["id"],))
    conn.execute("UPDATE products SET created_at = now() - interval '2 days', published_at = now() - interval '2 days' "
                 "WHERE code = %s", (product["code"],))
    conn.execute("UPDATE material_requests SET created_at = now() - interval '7 days' WHERE id = %s", (req["id"],))
    return product["code"]


def main() -> None:
    parser = argparse.ArgumentParser(description="Reset and seed Rethread demonstration data")
    parser.add_argument("--reset", action="store_true", help="required: wipes ALL rows before seeding")
    args = parser.parse_args()
    if not args.reset:
        parser.error("refusing to run without --reset (this deletes all data)")
    from .config import settings
    with psycopg.connect(settings.database_url, row_factory=dict_row) as conn:
        summary = reset_and_seed(conn)
        conn.commit()
    print(f"Seeded demonstration data: {summary}")


if __name__ == "__main__":
    main()
