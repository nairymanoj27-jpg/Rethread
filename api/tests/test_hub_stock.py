from conftest import demo_source_codes, sql
from test_privacy import _assert_clean

from app.seed import uid


def _activate(api, codes, collector=None):
    return api.post("admin", "/api/admin/pickups", json={"lot_codes": codes, "collector_user_id": collector})


def _collect_and_receive(api, batch_code):
    batch = api.get("collector1", f"/api/batches/{batch_code}").json()
    for s in batch["stops"]:
        r = api.post("collector1", f"/api/batches/{batch_code}/stops/{s['id']}/collect",
                     json={"actual_g": s["planned_g"], "observed_condition": "clean_dry"})
        assert r.status_code == 200, r.text
    for s in api.get("ngo1", f"/api/batches/{batch_code}").json()["stops"]:
        r = api.post("ngo1", f"/api/batches/{batch_code}/stops/{s['id']}/receive",
                     json={"received_g": s["actual_g"], "received_condition": "clean_dry"})
        assert r.status_code == 200, r.text
    return api.post("ngo1", f"/api/batches/{batch_code}/finalize-receiving").json()["processing_code"]


def test_admin_sees_waiting_lots_with_pickup_details(api):
    body = api.get("admin", "/api/admin/pickup-candidates").json()
    assert body["min_pickup_g"] == 5000
    codes = {l["code"] for l in body["lots"]}
    assert set(demo_source_codes()) <= codes
    assert all(l["pickup_address"] and l["lat"] for l in body["lots"])
    assert api.get("ngo2", "/api/admin/pickup-candidates").status_code == 403


def test_pickup_needs_5kg(api):
    r = _activate(api, demo_source_codes()[:2])  # 4 kg
    assert r.status_code == 400 and "at least 5 kg" in r.json()["detail"]


def test_activate_assigns_collector_who_sees_addresses(api):
    codes = demo_source_codes()  # 3 x 2 kg
    r = _activate(api, codes)
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["total_g"] == 6000 and body["stops"] == 3 and body["assignment"]["assigned"]
    batch = api.get("collector1", f"/api/batches/{body['batch_code']}").json()
    assert batch["can_view_private"] and all(s["pickup_address"] for s in batch["stops"])
    assert all(row["available_g"] == 0 for row in
               sql("SELECT available_g FROM material_lots WHERE code = ANY(%s)", (codes,)))
    # The same lots cannot be sent out twice.
    assert _activate(api, codes).status_code == 409


def test_admin_cannot_pick_a_collector_without_capacity(api):
    r = _activate(api, demo_source_codes(), collector=str(uid("collector2")))  # 4 kg capacity, 6 kg batch
    assert r.status_code == 409 and "cannot take this batch" in r.json()["detail"]


def test_hub_stock_is_claimed_once_and_becomes_the_makers_material(api):
    body = _activate(api, demo_source_codes()).json()
    request_code = body["request_code"]
    assert api.post("ngo3", f"/api/hub-stock/{request_code}/claim").status_code == 409  # not at the hub yet

    processing_code = _collect_and_receive(api, body["batch_code"])
    stock = next(s for s in api.get("ngo3", "/api/hub-stock").json() if s["request_code"] == request_code)
    assert stock["batch_status"] == "received" and stock["received_g"] == 6000 and stock["claimed_by"] is None
    assert stock["fabrics"] == ["cotton"]  # a real list, not the string "{cotton}"
    _assert_clean(stock)

    assert api.post("ngo3", f"/api/hub-stock/{request_code}/claim").json()["claimed"]
    assert api.post("ngo2", f"/api/hub-stock/{request_code}/claim").status_code == 409

    detail = api.get("ngo1", f"/api/processing/{processing_code}").json()
    inputs = [{"input_id": i["id"], "usable_g": i["input_g"], "rejected_g": 0, "loss_g": 0} for i in detail["inputs"]]
    assert api.post("ngo1", f"/api/processing/{processing_code}/complete", json={"inputs": inputs}).status_code == 200
    r = api.post("ngo3", "/api/products", json={
        "processing_code": processing_code, "title": "Hub stock tote", "product_type": "patchwork_bag",
        "material_used_g": 1000, "price_inr": 499})
    assert r.status_code == 201, r.text
    assert any(p["code"] == r.json()["code"] for p in api.client.get("/api/shop/products").json())


def test_round_nobody_can_carry_is_refused_and_reserves_nothing(api):
    lots = api.get("admin", "/api/admin/pickup-candidates").json()["lots"]
    codes = [l["code"] for l in lots]  # every waiting lot: more stops and kilograms than any collector takes
    r = _activate(api, codes)
    assert r.status_code == 409 and "No collector can take this round" in r.json()["detail"]
    assert sql("SELECT count(*) AS n FROM material_lots WHERE code = ANY(%s) AND allocated_g > 0", (codes,))[0]["n"] == 0
