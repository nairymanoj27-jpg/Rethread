from conftest import new_cotton_request, run_demo_flow, sql
from test_privacy import _assert_clean

from app.services.pricing import MAKER_PRICE_INR_PER_KG, inr

SELLER = {"account_type": "seller", "username": "consent.check", "password": "password123", "name": "C",
          "phone": "9000000000", "category": "household", "locality": "Vijayanagar", "address_line": "1 Road",
          "lat": 12.97, "lng": 77.53}


def test_registration_requires_consent(api):
    r = api.client.post("/api/auth/register", json=SELLER)
    assert r.status_code == 422 and "privacy notice" in r.text
    r = api.client.post("/api/auth/register", json={**SELLER, "consent": True})
    assert r.status_code == 201, r.text
    row = sql("SELECT consent_at, consent_version FROM users WHERE username = 'consent.check'")[0]
    assert row["consent_at"] is not None and row["consent_version"]


def _seller_stops(seller):
    return sql("""SELECT s.actual_g, s.received_g FROM collection_stops s JOIN material_lots l ON l.id = s.lot_id
                  JOIN users u ON u.id = l.seller_id WHERE u.username = %s AND s.status = 'collected'""", (seller,))


def _expected(seller):
    stops = _seller_stops(seller)  # includes the seed's pre-completed denim journey
    return (sum(inr(s["received_g"], "supplier") for s in stops if s["received_g"] is not None),
            sum(inr(s["actual_g"], "supplier") for s in stops if s["received_g"] is None))


def test_seller_earnings_pending_until_hub_confirms(api):
    run_demo_flow(api, stage="collected")
    e = api.get("tailor", "/api/seller/earnings").json()
    confirmed, pending = _expected("tailor")
    assert (e["confirmed_inr"], e["pending_inr"]) == (confirmed, pending)
    assert pending > 0  # doorstep weight gives an estimate before the hub confirms


def test_seller_earnings_use_hub_confirmed_weight(api):
    seed_only = api.get("tailor", "/api/seller/earnings").json()["confirmed_inr"]
    run_demo_flow(api, stage="received")
    e = api.get("tailor", "/api/seller/earnings").json()
    confirmed, _ = _expected("tailor")
    assert (e["confirmed_inr"], e["pending_inr"]) == (confirmed, 0)
    assert e["confirmed_inr"] > seed_only


def test_public_impact_reports_payouts_without_private_data(api):
    run_demo_flow(api)
    r = api.client.get("/api/public/impact")
    assert r.status_code == 200
    body = r.json()
    received = sql("SELECT received_g FROM collection_stops WHERE received_g IS NOT NULL")
    assert body["supplier_income_inr"] == sum(inr(s["received_g"], "supplier") for s in received)
    assert body["suppliers_paid"] >= 2  # household + tailor from the demo flow
    assert body["avg_sources_per_collection"] >= 2
    _assert_clean(body)


def test_request_shows_maker_cost_estimate(api):
    code = new_cotton_request(api)
    pricing = api.get("ngo2", f"/api/requests/{code}").json()["pricing"]
    assert pricing["estimated_max_inr"] == 5000 * MAKER_PRICE_INR_PER_KG // 1000


def test_listing_minimum_and_other_text(api):
    base = {"colour": "blue", "format": "large_patch", "condition": "clean_dry"}
    r = api.post("tailor", "/api/lots", json={**base, "fabric_family": "cotton", "estimated_g": 1500})
    assert r.status_code == 422  # below the 2 kg minimum listing
    r = api.post("tailor", "/api/lots", json={**base, "fabric_family": "other", "estimated_g": 2000})
    assert r.status_code == 422 and "Describe the fabric" in r.text
    r = api.post("tailor", "/api/lots", json={**base, "fabric_family": "other", "fabric_other": "Khadi",
                                              "estimated_g": 2000})
    assert r.status_code == 201, r.text
    lot = api.get("tailor", f"/api/lots/{r.json()['code']}").json()["lot"]
    assert (lot["fabric_family"], lot["fabric_other"]) == ("other", "Khadi")


def test_ngo_requests_and_pickups_start_at_5kg(api):
    r = api.post("ngo2", "/api/requests", json={
        "title": "Small", "intended_use": "Test", "preferred_fabric": "cotton", "required_g": 3000})
    assert r.status_code == 400 and "5 kg" in r.json()["detail"]
    # A 5 kg NGO request that only finds 4 kg cannot be scheduled as a partial pickup.
    sql("UPDATE material_lots SET status = 'withdrawn' WHERE fabric_family = 'cotton' AND condition = 'clean_dry' "
        "AND colour IN ('green', 'red') RETURNING id")
    code = api.post("ngo2", "/api/requests", json={
        "title": "Five", "intended_use": "Test", "preferred_fabric": "cotton", "required_g": 5000}).json()["code"]
    assert api.post("ngo2", f"/api/requests/{code}/allocate").json()["allocated_g"] == 4000
    r = api.post("ngo2", f"/api/requests/{code}/schedule")
    assert r.status_code == 409 and "at least 5 kg" in r.json()["detail"]
