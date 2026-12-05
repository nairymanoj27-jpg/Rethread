from conftest import run_demo_flow, sql


def _inputs(api, code):
    return api.get("ngo1", f"/api/processing/{code}").json()["inputs"]


def test_mass_balance_enforced(api):
    flow = run_demo_flow(api, stage="received")
    inputs = _inputs(api, flow["processing"])
    bad = [{"input_id": i["id"], "usable_g": i["input_g"], "rejected_g": 10, "loss_g": 0,
            "rejection_reasons": ["stained"]} for i in inputs]
    r = api.post("ngo1", f"/api/processing/{flow['processing']}/complete", json={"inputs": bad})
    assert r.status_code == 400 and "Mass balance" in r.json()["detail"]


def test_rejection_reason_required(api):
    flow = run_demo_flow(api, stage="received")
    inputs = _inputs(api, flow["processing"])
    body = [{"input_id": i["id"], "usable_g": i["input_g"] - 100, "rejected_g": 100, "loss_g": 0} for i in inputs]
    r = api.post("ngo1", f"/api/processing/{flow['processing']}/complete", json={"inputs": body})
    assert r.status_code == 400 and "rejection reason" in r.json()["detail"]


def test_completion_verifies_material_and_fulfils_request(api):
    flow = run_demo_flow(api, stage="processed")
    p = flow["processed"]
    assert p["input_g"] == p["usable_g"] + p["rejected_g"] + p["loss_g"]
    assert (p["input_g"], p["usable_g"], p["rejected_g"], p["loss_g"]) == (4610, 3650, 750, 210)
    levels = sql("""SELECT DISTINCT l.verification FROM material_lots l JOIN collection_stops s ON s.lot_id = l.id
                    JOIN collection_batches b ON b.id = s.batch_id WHERE b.code = %s""", (flow["batch"],))
    assert levels == [{"verification": "processor_verified"}]
    req = sql("SELECT status FROM material_requests WHERE code = %s", (flow["request"],))[0]
    assert req["status"] == "partially_fulfilled"  # 3,650 g usable < 4,500 g threshold
    assert sql("SELECT status FROM collection_batches WHERE code = %s", (flow["batch"],))[0]["status"] == "completed"


def test_corrections_are_recorded_not_overwritten(api):
    flow = run_demo_flow(api, stage="processed")
    code = flow["processing"]
    i = _inputs(api, code)[0]
    r = api.post("ngo1", f"/api/processing/{code}/corrections", json={
        "input_id": i["id"], "usable_g": i["usable_g"] + 50, "rejected_g": i["rejected_g"] - 50, "loss_g": i["loss_g"],
        "rejection_reasons": ["stained"], "reason": "Re-sorted rejected pile"})
    assert r.status_code == 200, r.text
    detail = api.get("ngo1", f"/api/processing/{code}").json()
    assert detail["usable_g"] == 3700
    assert detail["input_g"] == detail["usable_g"] + detail["rejected_g"] + detail["loss_g"]
    assert len(detail["corrections"]) == 1
    assert detail["corrections"][0]["metadata"]["before"]["usable_g"] == i["usable_g"]


def test_completed_processing_cannot_be_resubmitted(api):
    flow = run_demo_flow(api, stage="processed")
    inputs = _inputs(api, flow["processing"])
    body = [{"input_id": i["id"], "usable_g": i["input_g"], "rejected_g": 0, "loss_g": 0} for i in inputs]
    r = api.post("ngo1", f"/api/processing/{flow['processing']}/complete", json={"inputs": body})
    assert r.status_code == 409


def test_correction_can_change_request_fulfilment(api):
    flow = run_demo_flow(api, stage="processed")
    code = flow["processing"]
    assert sql("SELECT status FROM material_requests WHERE code = %s", (flow["request"],))[0]["status"] \
        == "partially_fulfilled"
    # Re-sorting every rejected and lost pile into usable lifts 3,650 g to 4,610 g, above the 4,500 g threshold.
    for i in _inputs(api, code):
        r = api.post("ngo1", f"/api/processing/{code}/corrections", json={
            "input_id": i["id"], "usable_g": i["input_g"], "rejected_g": 0, "loss_g": 0,
            "reason": "Re-sorted rejected pile"})
        assert r.status_code == 200, r.text
    assert r.json()["request_status"] == "fulfilled"
    assert sql("SELECT status FROM material_requests WHERE code = %s", (flow["request"],))[0]["status"] == "fulfilled"
