from conftest import demo_source_codes, lot_code_of, new_cotton_request, sql


def lot_state(code):
    return sql("SELECT allocated_g, available_g, status FROM material_lots WHERE code = %s", (code,))[0]


def test_multi_source_allocation_5kg(api):
    code = new_cotton_request(api)
    r = api.post("ngo2", f"/api/requests/{code}/allocate")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["allocated_g"] == 5000 and body["sufficient"]
    got = {a["lot_code"]: a["allocated_g"] for a in body["new_allocations"]}
    # Three 2 kg sources combine: two give everything, the third gives the last 1 kg.
    assert set(got) == set(demo_source_codes()) and sorted(got.values()) == [1000, 2000, 2000]
    assert sorted(lot_state(code)["available_g"] for code in demo_source_codes()) == [0, 0, 1000]
    # Collection is generated automatically once enough is reserved.
    assert body["collection"]["batch_code"].startswith("COL-")


def test_partial_allocation(api):
    code = new_cotton_request(api, required_g=12000)
    body = api.post("ngo2", f"/api/requests/{code}/allocate").json()
    # 2000 + 2000 + 2000 + 3000 (green, lower score) of clean cotton exist.
    assert body["allocated_g"] == 9000
    assert body["status"] == "partially_matched"
    assert body["collection"] is None
    # Maker may choose to proceed with what was found.
    r = api.post("ngo2", f"/api/requests/{code}/schedule")
    assert r.status_code == 200, r.text


def test_insufficient_inventory(api):
    r = api.post("ngo2", "/api/requests", json={
        "title": "Wool", "intended_use": "Felt", "preferred_fabric": "wool", "required_g": 6000})
    code = r.json()["code"]
    body = api.post("ngo2", f"/api/requests/{code}/allocate").json()
    assert body["allocated_g"] == 0 and body["status"] == "open" and not body["sufficient"]
    failed = api.get("admin", "/api/admin/allocations").json()["insufficient_attempts"]
    assert any(f["request_code"] == code for f in failed)


def test_cancel_releases_reservations(api):
    code = new_cotton_request(api)
    api.post("ngo2", f"/api/requests/{code}/allocate")
    r = api.post("ngo2", f"/api/requests/{code}/cancel")
    assert r.status_code == 200 and r.json()["released"] == 3
    for code in demo_source_codes():
        state = lot_state(code)
        assert state["allocated_g"] == 0 and state["status"] == "available"
    assert api.get("admin", "/api/admin/reconciliation").json()["ok"]


def test_allocation_is_idempotent(api):
    code = new_cotton_request(api)
    first = api.post("ngo2", f"/api/requests/{code}/allocate").json()
    second = api.post("ngo2", f"/api/requests/{code}/allocate").json()
    assert second["idempotent_repeat"] and second["new_allocations"] == []
    assert second["allocated_g"] == first["allocated_g"] == 5000
    rows = sql("""SELECT count(*) AS n FROM allocations a JOIN material_requests r ON r.id = a.request_id
                  WHERE r.code = %s""", (code,))
    assert rows[0]["n"] == 3


def test_reservation_expiry_releases_stock(api):
    code = new_cotton_request(api, required_g=12000)
    api.post("ngo2", f"/api/requests/{code}/allocate")
    sql("""UPDATE allocations SET reserved_until = now() - interval '1 minute'
           WHERE request_id = (SELECT id FROM material_requests WHERE code = %s) RETURNING id""", (code,))
    r = api.post("admin", "/api/admin/reservations/expire")
    assert r.json()["expired"] == 4
    assert lot_state(lot_code_of("household"))["status"] == "available"
    req = sql("SELECT status, allocated_g FROM material_requests WHERE code = %s", (code,))[0]
    assert req == {"status": "open", "allocated_g": 0}
    assert api.get("admin", "/api/admin/reconciliation").json()["ok"]


def test_withdraw_blocked_when_allocated(api):
    code = new_cotton_request(api)
    api.post("ngo2", f"/api/requests/{code}/allocate")
    r = api.post("household", f"/api/lots/{lot_code_of('household')}/withdraw")
    assert r.status_code == 409
