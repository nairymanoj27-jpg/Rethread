from conftest import lot_code_of, new_cotton_request, sql


def lot_state(code):
    return sql("SELECT allocated_g, available_g, status FROM material_lots WHERE code = %s", (code,))[0]


def test_multi_source_allocation_5kg(api):
    code = new_cotton_request(api)
    r = api.post("maker.priya", f"/api/requests/{code}/allocate")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["allocated_g"] == 5000 and body["sufficient"]
    got = {a["lot_code"]: a["allocated_g"] for a in body["new_allocations"]}
    assert got == {lot_code_of("seller.asha"): 2000, lot_code_of("seller.ravi"): 1000,
                   lot_code_of("seller.meena"): 2000}
    for seller in ("seller.asha", "seller.ravi", "seller.meena"):
        assert lot_state(lot_code_of(seller))["available_g"] == 0
    # Collection is generated automatically once enough is reserved.
    assert body["collection"]["batch_code"].startswith("COL-")


def test_partial_allocation(api):
    code = new_cotton_request(api, required_g=12000)
    body = api.post("maker.priya", f"/api/requests/{code}/allocate").json()
    # 2000 + 1000 + 2000 + 3000 (green, lower score) of clean cotton exist.
    assert body["allocated_g"] == 8000
    assert body["status"] == "partially_matched"
    assert body["collection"] is None
    # Maker may choose to proceed with what was found.
    r = api.post("maker.priya", f"/api/requests/{code}/schedule")
    assert r.status_code == 200, r.text


def test_insufficient_inventory(api):
    r = api.post("maker.priya", "/api/requests", json={
        "title": "Wool", "intended_use": "Felt", "preferred_fabric": "wool", "required_g": 1000})
    code = r.json()["code"]
    body = api.post("maker.priya", f"/api/requests/{code}/allocate").json()
    assert body["allocated_g"] == 0 and body["status"] == "open" and not body["sufficient"]
    failed = api.get("admin", "/api/admin/allocations").json()["insufficient_attempts"]
    assert any(f["request_code"] == code for f in failed)


def test_cancel_releases_reservations(api):
    code = new_cotton_request(api)
    api.post("maker.priya", f"/api/requests/{code}/allocate")
    r = api.post("maker.priya", f"/api/requests/{code}/cancel")
    assert r.status_code == 200 and r.json()["released"] == 3
    for seller in ("seller.asha", "seller.ravi", "seller.meena"):
        state = lot_state(lot_code_of(seller))
        assert state["allocated_g"] == 0 and state["status"] == "available"
    assert api.get("admin", "/api/admin/reconciliation").json()["ok"]


def test_allocation_is_idempotent(api):
    code = new_cotton_request(api)
    first = api.post("maker.priya", f"/api/requests/{code}/allocate").json()
    second = api.post("maker.priya", f"/api/requests/{code}/allocate").json()
    assert second["idempotent_repeat"] and second["new_allocations"] == []
    assert second["allocated_g"] == first["allocated_g"] == 5000
    rows = sql("""SELECT count(*) AS n FROM allocations a JOIN material_requests r ON r.id = a.request_id
                  WHERE r.code = %s""", (code,))
    assert rows[0]["n"] == 3


def test_reservation_expiry_releases_stock(api):
    code = new_cotton_request(api, required_g=12000)
    api.post("maker.priya", f"/api/requests/{code}/allocate")
    sql("""UPDATE allocations SET reserved_until = now() - interval '1 minute'
           WHERE request_id = (SELECT id FROM material_requests WHERE code = %s) RETURNING id""", (code,))
    r = api.post("admin", "/api/admin/reservations/expire")
    assert r.json()["expired"] == 4
    assert lot_state(lot_code_of("seller.asha"))["status"] == "available"
    req = sql("SELECT status, allocated_g FROM material_requests WHERE code = %s", (code,))[0]
    assert req == {"status": "open", "allocated_g": 0}
    assert api.get("admin", "/api/admin/reconciliation").json()["ok"]


def test_withdraw_blocked_when_allocated(api):
    code = new_cotton_request(api)
    api.post("maker.priya", f"/api/requests/{code}/allocate")
    r = api.post("seller.asha", f"/api/lots/{lot_code_of('seller.asha')}/withdraw")
    assert r.status_code == 409
