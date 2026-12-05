import json

from conftest import register_maker, run_demo_flow
from test_privacy import PRIVATE_MARKERS


def test_passport_shows_correct_journey(api):
    flow = run_demo_flow(api)
    r = api.get(None, f"/api/public/passport/{flow['product']}")  # no login needed
    assert r.status_code == 200
    p = r.json()
    assert p["product"]["title"] == "Patchwork Tote Bag"
    m = p["material"]
    assert m["source_count"] == 3
    assert m["fabric_families"] == ["cotton"]
    assert m["verification_levels"] == ["processor_verified"]
    assert (m["allocated_g"], m["collected_g"], m["received_g"]) == (5000, 4700, 4610)
    assert (m["usable_g"], m["rejected_g"], m["loss_g"]) == (3650, 750, 210)
    assert sorted(s["seller_category"] for s in m["sources"]) == ["household", "tailoring_shop", "tailoring_shop"]
    assert {s["locality"] for s in m["sources"]} == {"Rajajinagar", "Basaveshwaranagar", "Chandra Layout"}
    assert p["journey"]["collection_code"] == flow["batch"]
    assert p["journey"]["collector_label"] == "Demo collector"
    assert len(p["journey"]["milestones"]) >= 6


def test_passport_exposes_no_private_information(api):
    flow = run_demo_flow(api)
    text = json.dumps(api.get(None, f"/api/public/passport/{flow['product']}").json())
    for marker in PRIVATE_MARKERS + ("Arjun", "collector_id", "processor_id", "username"):
        assert marker not in text, marker


def test_archived_or_unknown_products_are_not_public(api):
    flow = run_demo_flow(api)
    assert api.post("admin", f"/api/admin/products/{flow['product']}/status", json={"status": "archived"}).status_code == 200
    assert api.get(None, f"/api/public/passport/{flow['product']}").status_code == 404
    assert api.get(None, "/api/public/passport/PDB-26-ZZZZZ").status_code == 404


def test_product_cannot_exceed_usable_material(api):
    flow = run_demo_flow(api, stage="processed")
    r = api.post("ngo2", "/api/products", json={
        "processing_code": flow["processing"], "title": "Too big", "product_type": "other", "material_used_g": 99999})
    assert r.status_code == 400
    r = api.post(register_maker(api), "/api/products", json={
        "processing_code": flow["processing"], "title": "Not mine", "product_type": "other", "material_used_g": 100})
    assert r.status_code == 403


def test_seeded_demo_product_is_public(api):
    products = api.get(None, "/api/public/products").json()
    assert len(products) == 12 and all(p["is_demo"] for p in products)  # the seeded marketplace catalogue


def test_republishing_archived_product_cannot_overuse_material(api):
    flow = run_demo_flow(api)  # product uses 3,000 g of 3,650 g usable
    first = flow["product"]
    assert api.post("admin", f"/api/admin/products/{first}/status", json={"status": "archived"}).status_code == 200
    r = api.post("ngo2", "/api/products", json={
        "processing_code": flow["processing"], "title": "Second Tote", "product_type": "patchwork_bag",
        "material_used_g": 3000})
    assert r.status_code == 201, r.text
    r = api.post("admin", f"/api/admin/products/{first}/status", json={"status": "published"})
    assert r.status_code == 409 and "remains" in r.json()["detail"]
