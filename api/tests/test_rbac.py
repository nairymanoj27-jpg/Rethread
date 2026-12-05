from conftest import COTTON_REQUEST, new_cotton_request, run_demo_flow


def test_seller_cannot_create_maker_request(api):
    r = api.post("seller.asha", "/api/requests", json=COTTON_REQUEST)
    assert r.status_code == 403


def test_maker_cannot_create_lot(api):
    r = api.post("maker.priya", "/api/lots", json={
        "fabric_family": "cotton", "colour": "blue", "format": "strip", "condition": "clean_dry", "estimated_g": 500})
    assert r.status_code == 403


def test_ordinary_users_cannot_access_admin(api):
    for user in ("seller.asha", "maker.priya", "ngo.manager", "collector.arjun", "processor.lakshmi"):
        assert api.get(user, "/api/admin/overview").status_code == 403
        assert api.post(user, "/api/admin/demo/reset", json={"confirm": "RESET"}).status_code == 403


def test_unauthenticated_requests_rejected(api):
    assert api.get(None, "/api/requests").status_code == 401
    assert api.get(None, "/api/admin/users").status_code == 401


def test_maker_cannot_view_another_makers_request(api):
    code = new_cotton_request(api, maker="maker.priya")
    assert api.get("maker.kavya", f"/api/requests/{code}").status_code == 403
    assert api.post("maker.kavya", f"/api/requests/{code}/allocate").status_code == 403


def test_unapproved_ngo_blocked_from_operations(api):
    assert api.get("ngo.pending", "/api/batches").status_code == 403
    assert api.get("collector.pending", "/api/batches").status_code == 403


def test_unapproved_org_collector_never_assigned(api):
    flow = run_demo_flow(api, stage="batch")
    note = api.get("admin", f"/api/batches/{flow['batch']}").json()
    names = [c["display_name"] for c in note["assignment_details"]]
    assert "Pending Org Collector (Demo)" not in names
    assert api.get("collector.pending", f"/api/batches/{flow['batch']}").status_code == 403


def test_unassigned_collector_cannot_confirm_stop(api):
    flow = run_demo_flow(api, stage="batch")
    batch = api.get("collector.arjun", f"/api/batches/{flow['batch']}").json()
    stop_id = batch["stops"][0]["id"]
    r = api.post("collector.imran", f"/api/batches/{flow['batch']}/stops/{stop_id}/collect",
                 json={"actual_g": batch["stops"][0]["planned_g"], "observed_condition": "clean_dry"})
    assert r.status_code == 403
    # The NGO coordinator is not the assigned collector either.
    r = api.post("ngo.manager", f"/api/batches/{flow['batch']}/stops/{stop_id}/arrive")
    assert r.status_code == 403


def test_seller_cannot_withdraw_other_sellers_lot(api):
    from conftest import lot_code_of
    code = lot_code_of("seller.ravi")
    assert api.post("seller.asha", f"/api/lots/{code}/withdraw").status_code == 403


def test_maker_cannot_process_or_receive(api):
    flow = run_demo_flow(api, stage="received")
    assert api.get("maker.priya", f"/api/processing/{flow['processing']}").status_code == 403
