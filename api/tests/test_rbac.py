from conftest import COTTON_REQUEST, lot_code_of, new_cotton_request, register_maker, run_demo_flow, sql


def test_seller_cannot_create_maker_request(api):
    r = api.post("household", "/api/requests", json=COTTON_REQUEST)
    assert r.status_code == 403


def test_maker_cannot_create_lot(api):
    r = api.post("ngo2", "/api/lots", json={
        "fabric_family": "cotton", "colour": "blue", "format": "strip", "condition": "clean_dry", "estimated_g": 500})
    assert r.status_code == 403


def test_ordinary_users_cannot_access_admin(api):
    for user in ("household", "ngo2", "ngo1", "collector1", "ngo1"):
        assert api.get(user, "/api/admin/overview").status_code == 403
        assert api.post(user, "/api/admin/demo/reset", json={"confirm": "RESET"}).status_code == 403


def test_unauthenticated_requests_rejected(api):
    assert api.get(None, "/api/requests").status_code == 401
    assert api.get(None, "/api/admin/users").status_code == 401


def test_maker_cannot_view_another_makers_request(api):
    code = new_cotton_request(api, maker="ngo2")
    other = register_maker(api)
    assert api.get(other, f"/api/requests/{code}").status_code == 403
    assert api.post(other, f"/api/requests/{code}/allocate").status_code == 403


def _pending_org_collector(api) -> str:
    """Register a new NGO (pending approval) and give its member collector permission."""
    r = api.client.post("/api/auth/register", json={
        "account_type": "ngo", "username": "pending.ngo", "password": "demo1234", "consent": True, "organisation_name": "Pending Org",
        "contact_person": "Pending Person", "category": "ngo", "operating_area": "West Bengaluru"})
    assert r.status_code == 201, r.text
    user = r.json()["user"]
    api._tokens["pending.ngo"] = r.json()["access_token"]
    g = api.post("admin", f"/api/admin/users/{user['id']}/roles", json={
        "role": "collector", "action": "grant", "capacity_g": 30000, "start_lat": 12.989, "start_lng": 77.54})
    assert g.status_code == 200, g.text
    return "pending.ngo"


def test_unapproved_ngo_blocked_from_operations(api):
    user = _pending_org_collector(api)
    assert api.get(user, "/api/batches").status_code == 403
    assert api.get(user, "/api/hub/receiving").status_code == 403


def test_unapproved_org_collector_never_assigned(api):
    user = _pending_org_collector(api)
    flow = run_demo_flow(api, stage="batch")
    details = api.get("admin", f"/api/batches/{flow['batch']}").json()["assignment_details"]
    assert "Pending Person" not in [c["display_name"] for c in details]
    assert api.get(user, f"/api/batches/{flow['batch']}").status_code == 403


def test_unassigned_collector_cannot_confirm_stop(api):
    flow = run_demo_flow(api, stage="batch")
    batch = api.get("collector1", f"/api/batches/{flow['batch']}").json()
    stop_id = batch["stops"][0]["id"]
    r = api.post("collector2", f"/api/batches/{flow['batch']}/stops/{stop_id}/collect",
                 json={"actual_g": batch["stops"][0]["planned_g"], "observed_condition": "clean_dry"})
    assert r.status_code == 403
    # The NGO coordinator is not the assigned collector either.
    r = api.post("ngo1", f"/api/batches/{flow['batch']}/stops/{stop_id}/arrive")
    assert r.status_code == 403


def test_seller_cannot_withdraw_other_sellers_lot(api):
    from conftest import lot_code_of
    code = lot_code_of("tailor", colour="red")
    assert api.post("household", f"/api/lots/{code}/withdraw").status_code == 403


def test_maker_cannot_process_or_receive(api):
    flow = run_demo_flow(api, stage="received")
    assert api.get("ngo2", f"/api/processing/{flow['processing']}").status_code == 403


def test_seller_can_delete_only_their_own_lot_photos(api):
    code = lot_code_of("tailor", colour="blue")
    name = "a" * 32 + ".jpg"
    sql("UPDATE material_lots SET photo_paths = ARRAY[%s] WHERE code = %s RETURNING id", (name, code))
    assert api.client.delete(f"/api/lots/{code}/photos/{name}",
                             headers={"Authorization": f"Bearer {api.token('household')}"}).status_code == 403
    r = api.client.delete(f"/api/lots/{code}/photos/{name}", headers={"Authorization": f"Bearer {api.token('tailor')}"})
    assert r.status_code == 200 and r.json()["photo_paths"] == []
