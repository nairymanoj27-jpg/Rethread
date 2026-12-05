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
TABLES = ("audit_log, inventory_events, order_items, orders, products, processing_inputs, processing_batches, collection_stops, "
          "collection_batches, allocations, material_requests, material_lots, collectors, hubs, maker_profiles, "
          "seller_profiles, user_roles, users, organisations")

_hash_cache: dict[str, str] = {}


def _pw() -> str:
    if DEMO_PASSWORD not in _hash_cache:
        _hash_cache[DEMO_PASSWORD] = hash_password(DEMO_PASSWORD)
    return _hash_cache[DEMO_PASSWORD]


def uid(name: str) -> uuid.UUID:
    return uuid.uuid5(NS, name)


HUB = {"name": "Demo Hub – Vijayanagar (fictional)", "lat": 12.9716, "lng": 77.5330, "locality": "Vijayanagar"}

# Eight demo accounts:
#   admin, tailor, household, ngo1 (collection partner + hub + processor),
#   ngo2 (upcycling NGO acting as the buyer/maker), ngo3 (rehabilitation centre
#   whose trainees make products for the marketplace), collector1, collector2.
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
# Every lot is at least 2 kg, the minimum listing.
LOTS = [
    ("household", "cotton", "blue", "medium_patch", "clean_dry", 2000, 40, 15, "Source A in the demo script", None),
    ("tailor", "cotton", "red", "small_patch", "clean_dry", 2000, 60, 10, "Source B in the demo script", None),
    ("tailor", "cotton", "blue", "large_patch", "clean_dry", 2000, 25, 25, "Source C in the demo script (workroom)",
     TAILOR_WORKROOM),
    ("tailor", "cotton", "green", "medium_patch", "clean_dry", 3000, 50, 15, "Eligible but lower colour score", None),
    ("household", "cotton", "blue", "small_patch", "stained", 2000, 30, 8, "Excluded: stained", None),
    ("household", "cotton", "white", "mixed_pieces", "wet", 2000, None, None, "Excluded: wet", None),
    ("tailor", "linen", "beige", "medium_patch", "clean_dry", 2000, 20, 20, None, None),
    ("tailor", "polyester", "printed", "strip", "clean_dry", 2500, None, 5, None, None),
    ("tailor", "silk", "pink", "trim", "clean_dry", 2000, None, 3, None, None),
    ("household", "denim", "blue", "large_patch", "clean_dry", 2500, 12, 30, "Used by the pre-completed demo journey", None),
    ("tailor", "denim", "navy", "medium_patch", "clean_dry", 2500, 20, 15, "Used by the pre-completed demo journey", None),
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
    _user(conn, "ngo1", "Nandini · Demo Hub Collective (NGO 1)", ["ngo", "processor"], org_id=org,
          phone="+91-90000-00101")
    # NGO 2 is an upcycling NGO: it requests material and makes products.
    ngo2 = _user(conn, "ngo2", "GreenStitch Upcycling (Demo NGO 2)", ["maker"], phone="+91-90000-00300")
    conn.execute(
        """INSERT INTO maker_profiles (user_id, maker_type, organisation_name, locality, product_interests,
               preferred_fabrics) VALUES (%s, 'ngo', 'GreenStitch Upcycling Collective (fictional NGO 2)',
               'Vijayanagar', %s, %s)""",
        (ngo2, ["patchwork bags", "pouches", "hair accessories"], ["cotton", "denim"]),
    )
    ngo3 = _user(conn, "ngo3", "Navachetana Rehabilitation Centre (Demo NGO 3)", ["maker"], phone="+91-90000-00400")
    conn.execute(
        """INSERT INTO maker_profiles (user_id, maker_type, organisation_name, locality, product_interests,
               preferred_fabrics) VALUES (%s, 'ngo', 'Navachetana Rehabilitation Centre (fictional NGO 3)',
               'Kengeri', %s, %s)""",
        (ngo3, ["handmade clothing", "bags", "accessories"], ["cotton", "silk"]),
    )
    for username, name, lat, lng, cap, stops, available in COLLECTORS:
        user_id = _user(conn, username, name, ["collector"], org_id=org, phone="+91-90000-00110")
        conn.execute(
            """INSERT INTO collectors (user_id, organisation_id, start_lat, start_lng, capacity_g, max_stops,
                   is_available, vehicle, is_demo) VALUES (%s, %s, %s, %s, %s, %s, %s, 'Demo cargo e-bike', true)""",
            (user_id, org, lat, lng, cap, stops, available),
        )

    # --- Marketplace history ---------------------------------------------------
    # Run BEFORE the live-demo lots are listed, so these journeys can only use
    # their own lots (each request takes its lots completely).
    shop_products = [_seed_journey(conn, rng, j) for j in SHOP_JOURNEYS]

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
            "lots": len(lot_codes), "demo_product": journey,
            "shop_products": sum(len(p) for p in shop_products) + 2}


# Marketplace catalogue. Each journey lists its own lots, runs the full pipeline
# (reserve -> collect -> hub -> processing) and turns the usable material into
# priced products, so every shop item has a genuine material passport.
#   lots: (seller, colour, format, grams); products: material_used_g covers all units.
DENIM_JOURNEY = {
    "maker": "ngo2", "title": "Denim pouch batch (demo history)", "use": "Patchwork denim pouches",
    "fabric": "denim", "required_g": 5000, "lots": [], "days_ago": 6,  # NGO pickups start at 5 kg
    "products": [
        dict(title="Patchwork Denim Pouch (demo)", type="pouch", qty=6, grams=900, price=349, photo="denim-pouch",
             desc="Zip pouch made from recovered denim offcuts. Demonstration product.",
             care="Hand wash cold, dry flat.", note="Stitched by the GreenStitch upcycling team."),
        dict(title="Denim Patchwork Laptop Sleeve", type="patchwork_bag", qty=4, grams=1000, price=899,
             photo="denim-sleeve", desc="Padded 14-inch laptop sleeve pieced from blue and navy denim offcuts.",
             care="Spot clean.", note="Stitched by the GreenStitch upcycling team."),
    ],
}
NAVACHETANA_TAILORING = "Made by trainees of Navachetana's tailoring livelihood programme."
NAVACHETANA_ACCESSORIES = "Made by trainees of Navachetana's accessories workshop."
GREENSTITCH = "Stitched by the GreenStitch upcycling team."
SHOP_JOURNEYS = [
    {"maker": "ngo3", "title": "Cotton for livelihood workshop", "use": "Handmade clothing and bags",
     "fabric": "cotton", "days_ago": 12,
     "lots": [("household", "yellow", "large_patch", 2500), ("tailor", "printed", "medium_patch", 2500)],
     "products": [
         dict(title="Hand-stitched Patchwork Kurta", type="clothing", qty=5, grams=1500, price=1450, photo="kurta",
              desc="Straight-cut cotton kurta with a patchwork yoke, in sizes S to XL.",
              care="Machine wash gentle, cold. Dry in shade.", note=NAVACHETANA_TAILORING),
         dict(title="Patchwork Cotton Jhola Bag", type="patchwork_bag", qty=10, grams=1200, price=549, photo="jhola",
              desc="Roomy shoulder jhola with an inner pocket, pieced from printed cotton.",
              care="Hand wash cold.", note=NAVACHETANA_TAILORING),
         dict(title="Kids Patchwork Frock", type="clothing", qty=6, grams=900, price=799, photo="frock",
              desc="Soft cotton frock for ages 3 to 6, with a patchwork hem.",
              care="Machine wash gentle, cold.", note=NAVACHETANA_TAILORING),
         dict(title="Quilted Table Runner", type="home_decor", qty=4, grams=600, price=699, photo="runner",
              desc="Hand-quilted 150 cm table runner in yellow and printed cotton.",
              care="Hand wash cold, iron on low.", note=NAVACHETANA_TAILORING),
     ]},
    {"maker": "ngo3", "title": "Silk scraps for accessories", "use": "Hair accessories and jewellery",
     "fabric": "silk", "days_ago": 10,
     "lots": [("tailor", "red", "trim", 2500), ("household", "pink", "small_patch", 2500)],
     "products": [
         dict(title="Silk Scrunchie Set (3)", type="hair_accessory", qty=15, grams=450, price=249, photo="scrunchies",
              desc="Three gentle-hold scrunchies made from saree silk offcuts.",
              care="Hand wash cold.", note=NAVACHETANA_ACCESSORIES),
         dict(title="Fabric-bead Jhumka Earrings", type="fabric_jewellery", qty=20, grams=300, price=199,
              photo="jhumka", desc="Lightweight jhumkas wrapped in silk, on hypoallergenic hooks.",
              care="Keep dry.", note=NAVACHETANA_ACCESSORIES),
         dict(title="Silk Patchwork Potli Purse", type="purse", qty=8, grams=400, price=399, photo="potli",
              desc="Drawstring potli for festivals and weddings, lined with cotton.",
              care="Dry clean or gentle hand wash.", note=NAVACHETANA_ACCESSORIES),
     ]},
    {"maker": "ngo2", "title": "Linen for home goods", "use": "Cushion covers and kitchen linen",
     "fabric": "linen", "days_ago": 8,
     "lots": [("household", "beige", "large_patch", 2500), ("tailor", "grey", "medium_patch", 2500)],
     "products": [
         dict(title="Linen Patchwork Cushion Cover", type="home_decor", qty=8, grams=1200, price=649, photo="cushion",
              desc="16 x 16 inch cushion cover with a hidden zip, in beige and grey linen.",
              care="Machine wash cold, inside out.", note=GREENSTITCH),
         dict(title="Linen Kitchen Apron", type="clothing", qty=5, grams=1000, price=899, photo="apron",
              desc="Full-length apron with two pockets and adjustable neck strap.",
              care="Machine wash warm.", note=GREENSTITCH),
         dict(title="Linen Coaster Set (6)", type="home_decor", qty=10, grams=600, price=299, photo="coasters",
              desc="Six double-layer coasters, absorbent and washable.",
              care="Machine wash warm.", note=GREENSTITCH),
     ]},
]


def _seed_journey(conn: psycopg.Connection, rng: random.Random, j: dict) -> list[str]:
    """Drive one request through the real services and publish its products."""
    from .routers.lots import insert_lot
    from .routers.requests import insert_request, schedule_if_ready
    from .services import collection, processing
    from .services.allocation import allocate_request
    from .services.products import create_product

    for seller, colour, fmt, grams in j["lots"]:
        body = LotCreate(fabric_family=j["fabric"], colour=colour, format=fmt, condition="clean_dry", estimated_g=grams,
                         notes="Used by a completed marketplace journey (demo history)")
        insert_lot(conn, uid(seller), body, uid(seller), code=new_code("LOT", rng), is_demo=True)

    maker = load_user(conn, uid(j["maker"]))
    hub_staff = load_user(conn, uid("ngo1"))  # NGO 1 runs the hub and processes material
    req = insert_request(conn, maker.id, RequestCreate(
        title=j["title"], intended_use=j["use"], preferred_fabric=j["fabric"],
        required_g=j.get("required_g") or sum(lot[3] for lot in j["lots"]), acceptable_conditions=["clean_dry"]),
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
                                          verified_fabric=j["fabric"]))
    processing.complete_processing(conn, pb["code"], hub_staff, inputs, "Demo history: trimmed seams and hems")

    codes = []
    for p in j["products"]:
        product = create_product(conn, maker, ProductCreate(
            processing_code=pb["code"], title=p["title"], product_type=p["type"], description=p["desc"],
            care_instructions=p["care"], quantity=p["qty"], material_used_g=p["grams"], price_inr=p["price"],
            artisan_note=p["note"]), code=new_code("PDB", rng), is_demo=True)
        conn.execute("UPDATE products SET photo_path = %s WHERE code = %s", (f"demo/{p['photo']}.svg", product["code"]))
        codes.append(product["code"])

    # Spread the historical milestones over the past days so passport timelines read naturally.
    d = j["days_ago"]
    conn.execute(
        """UPDATE collection_batches SET created_at = now() - make_interval(days => %s),
               assigned_at = now() - make_interval(days => %s), collected_at = now() - make_interval(days => %s),
               received_at = now() - make_interval(days => %s), completed_at = now() - make_interval(days => %s)
           WHERE id = %s""", (d, d, d - 1, d - 1, d - 3, batch["id"]))
    conn.execute(
        """UPDATE processing_batches SET created_at = now() - make_interval(days => %s),
               started_at = now() - make_interval(days => %s), completed_at = now() - make_interval(days => %s)
           WHERE id = %s""", (d - 1, d - 2, d - 3, pb["id"]))
    conn.execute("UPDATE products SET created_at = now() - make_interval(days => %s), "
                 "published_at = now() - make_interval(days => %s) WHERE code = ANY(%s)", (d - 4, d - 4, codes))
    conn.execute("UPDATE material_requests SET created_at = now() - make_interval(days => %s) WHERE id = %s",
                 (d + 1, req["id"]))
    return codes


def _seed_completed_journey(conn: psycopg.Connection, rng: random.Random) -> str:
    """The finished denim journey from the live-demo lots: product browsing and the
    passport have content before the demo, and it is the fallback if the demo is interrupted."""
    return _seed_journey(conn, rng, DENIM_JOURNEY)[0]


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
