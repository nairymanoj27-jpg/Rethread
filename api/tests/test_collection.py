from conftest import new_cotton_request, run_demo_flow, sql

from app.seed import uid


def test_batch_created_and_nearest_suitable_collector_assigned(api):
    flow = run_demo_flow(api, stage="batch")
    batch = api.get("admin", f"/api/batches/{flow['batch']}").json()
    assert batch["status"] == "assigned"
    assert batch["collector"]["display_name"] == "Arjun (Demo collector)"
    assert batch["planned_g"] == 5000 and len(batch["stops"]) == 3
    details = {c["display_name"]: c for c in batch["assignment_details"]}
    assert not details["Sana (Demo collector)"]["eligible"]
    assert any("capacity" in r for r in details["Sana (Demo collector)"]["reasons"])
    assert "marked unavailable" in details["Dev (Demo collector)"]["reasons"]
    assert details["Imran (Demo collector)"]["eligible"]
    assert batch["route"]["label"] == "Suggested route (nearest-neighbour heuristic)"
    assert [s["seq"] for s in batch["stops"]] == [1, 2, 3]


def test_no_suitable_collector_leaves_batch_proposed(api):
    for name in ("collector.arjun", "collector.imran"):
        api.patch("admin", f"/api/admin/collectors/{uid(name)}", json={"is_available": False})
    code = new_cotton_request(api)
    body = api.post("maker.priya", f"/api/requests/{code}/allocate").json()
    batch_code = body["collection"]["batch_code"]
    assert body["collection"]["assignment"]["assigned"] is False
    batch = api.get("admin", f"/api/batches/{batch_code}").json()
    assert batch["status"] == "proposed" and batch["collector"] is None
    assert "No suitable collector" in batch["assignment_note"]
    # Manual assignment still enforces capacity...
    r = api.post("admin", f"/api/admin/batches/{batch_code}/assign", json={"collector_user_id": str(uid("collector.sana"))})
    assert r.status_code == 409 and "capacity" in r.json()["detail"]
    # ...and works once a collector is available again.
    api.patch("admin", f"/api/admin/collectors/{uid('collector.imran')}", json={"is_available": True})
    r = api.post("admin", f"/api/admin/batches/{batch_code}/assign", json={"collector_user_id": str(uid("collector.imran"))})
    assert r.status_code == 200 and r.json()["assigned"]


def test_pickup_transitions_and_discrepancy(api):
    flow = run_demo_flow(api, stage="batch")
    code = flow["batch"]
    stops = api.get("collector.arjun", f"/api/batches/{code}").json()["stops"]
    big = next(s for s in stops if s["planned_g"] == 2000)
    url = f"/api/batches/{code}/stops/{big['id']}"
    assert api.post("collector.arjun", url + "/arrive").status_code == 200
    # 1,850 g vs 2,000 g planned is a 7.5% gap: reason required.
    r = api.post("collector.arjun", url + "/collect", json={"actual_g": 1850, "observed_condition": "clean_dry"})
    assert r.status_code == 400
    r = api.post("collector.arjun", url + "/collect",
                 json={"actual_g": 1850, "observed_condition": "clean_dry", "discrepancy_reason": "Estimate high"})
    assert r.status_code == 200
    assert api.post("collector.arjun", url + "/collect",
                    json={"actual_g": 1850, "observed_condition": "clean_dry", "discrepancy_reason": "x"}).status_code == 409
    row = sql("SELECT estimated_g FROM material_lots l JOIN collection_stops s ON s.lot_id = l.id WHERE s.id = %s",
              (big["id"],))[0]
    assert row["estimated_g"] == 2000  # supplier estimate is never overwritten
    batch = api.get("admin", f"/api/batches/{code}").json()
    assert batch["status"] == "in_progress"
    req = sql("SELECT status FROM material_requests WHERE code = %s", (flow["request"],))[0]
    assert req["status"] == "in_collection"


def test_skip_releases_allocation(api):
    flow = run_demo_flow(api, stage="batch")
    stops = api.get("collector.arjun", f"/api/batches/{flow['batch']}").json()["stops"]
    small = next(s for s in stops if s["planned_g"] == 1000)
    r = api.post("collector.arjun", f"/api/batches/{flow['batch']}/stops/{small['id']}/skip",
                 json={"reason": "Supplier not home"})
    assert r.status_code == 200
    lot = sql("SELECT allocated_g, status FROM material_lots WHERE code = %s", (small["lot_code"],))[0]
    assert lot == {"allocated_g": 0, "status": "available"}
    assert api.get("admin", "/api/admin/reconciliation").json()["ok"]


def test_hub_receiving_rules(api):
    flow = run_demo_flow(api, stage="collected")
    code = flow["batch"]
    batch = api.get("ngo.manager", f"/api/batches/{code}").json()
    assert batch["status"] == "collected"
    stop = batch["stops"][0]
    url = f"/api/batches/{code}/stops/{stop['id']}/receive"
    # Separation of duties: the collector cannot confirm their own hub receipt.
    r = api.post("collector.arjun", url, json={"received_g": stop["actual_g"], "received_condition": "clean_dry"})
    assert r.status_code == 403
    # Finalising before every stop is received is refused.
    assert api.post("ngo.manager", f"/api/batches/{code}/finalize-receiving").status_code == 409
    r = api.post("ngo.manager", url, json={"received_g": stop["actual_g"] - 400, "received_condition": "dusty"})
    assert r.status_code == 400  # large gap needs a reason
    r = api.post("ngo.manager", url, json={"received_g": stop["actual_g"] - 400, "received_condition": "dusty",
                                           "discrepancy_reason": "Wet pieces removed"})
    assert r.status_code == 200


def test_full_receiving_creates_processing_batch(api):
    flow = run_demo_flow(api, stage="received")
    assert flow["processing"].startswith("PRC-")
    batch = api.get("ngo.manager", f"/api/batches/{flow['batch']}").json()
    assert batch["status"] == "received"
    t = batch["totals"]
    assert (t["planned_g"], t["collected_g"], t["received_g"]) == (5000, 4700, 4610)
