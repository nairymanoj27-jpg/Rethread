import json

from conftest import new_cotton_request, register_maker, run_demo_flow

PRIVATE_MARKERS = ("Demo address", "+91-", "pickup_lat", "pickup_lng", "pickup_address", "seller_phone",
                   "seller_name", "seller_id", "maker_id", "lot_notes", "Asha", "Ravi Tailors", "Demo house", "Demo shop", "Demo workroom")


def _assert_clean(payload):
    text = json.dumps(payload)
    for marker in PRIVATE_MARKERS:
        assert marker not in text, f"private field leaked: {marker}"


def test_matching_results_hide_supplier_private_data(api):
    code = new_cotton_request(api)
    body = api.get("ngo2", f"/api/requests/{code}/matches").json()
    assert body["matches"]
    _assert_clean(body)


def test_maker_tracking_hides_pickup_details(api):
    flow = run_demo_flow(api, stage="batch")
    details = api.get("ngo2", f"/api/requests/{flow['request']}").json()
    assert details["batch"]["can_view_private"] is False
    _assert_clean(details)
    _assert_clean(api.get("ngo2", f"/api/batches/{flow['batch']}").json())


def test_collector_sees_pickup_details_for_assigned_batch(api):
    flow = run_demo_flow(api, stage="batch")
    batch = api.get("collector1", f"/api/batches/{flow['batch']}").json()
    assert batch["can_view_private"] and batch["stops"][0]["pickup_address"]


def test_other_makers_and_sellers_cannot_view_batch(api):
    flow = run_demo_flow(api, stage="batch")
    assert api.get(register_maker(api), f"/api/batches/{flow['batch']}").status_code == 403
    assert api.get("household", f"/api/batches/{flow['batch']}").status_code == 403


def test_seller_collection_view_has_no_maker_identity(api):
    run_demo_flow(api, stage="batch")
    rows = api.get("household", "/api/seller/collections").json()
    assert rows
    text = json.dumps(rows)
    assert "Priya" not in text and "maker" not in text
