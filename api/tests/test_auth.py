from datetime import timedelta

from app.security import create_token
from app.seed import uid


def test_successful_login_returns_token_and_roles(api):
    r = api.client.post("/api/auth/login", json={"username": "maker.priya", "password": "demo1234"})
    assert r.status_code == 200
    body = r.json()
    assert body["access_token"]
    assert body["user"]["roles"] == ["maker"]


def test_invalid_password_rejected(api):
    r = api.client.post("/api/auth/login", json={"username": "maker.priya", "password": "wrong-password"})
    assert r.status_code == 401
    r = api.client.post("/api/auth/login", json={"username": "nobody.here", "password": "demo1234"})
    assert r.status_code == 401


def test_suspended_user_rejected(api):
    seller_id = str(uid("seller.asha"))
    token = api.token("seller.asha")
    assert api.post("admin", f"/api/admin/users/{seller_id}/suspend").status_code == 200
    r = api.client.post("/api/auth/login", json={"username": "seller.asha", "password": "demo1234"})
    assert r.status_code == 403
    # An already-issued token stops working immediately too.
    r = api.client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 403


def test_expired_token_rejected(api):
    token = create_token(uid("maker.priya"), expires_in=timedelta(seconds=-5))
    r = api.client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 401
    assert "expired" in r.json()["detail"].lower()


def test_tampered_token_rejected(api):
    token = api.token("maker.priya")[:-3] + "abc"
    r = api.client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 401


def test_public_registration_cannot_create_admin(api):
    r = api.client.post("/api/auth/register", json={
        "account_type": "admin", "username": "sneaky", "password": "password123", "name": "X"})
    assert r.status_code == 422


def test_seller_registration_creates_seller(api):
    r = api.client.post("/api/auth/register", json={
        "account_type": "seller", "username": "new.seller", "password": "password123", "name": "New Seller",
        "phone": "+91-90000-99999", "category": "household", "locality": "Vijayanagar",
        "address_line": "Somewhere", "lat": 12.97, "lng": 77.53})
    assert r.status_code == 201, r.text
    assert r.json()["user"]["roles"] == ["seller"]


def test_registered_ngo_is_pending_and_blocked(api):
    r = api.client.post("/api/auth/register", json={
        "account_type": "ngo", "username": "new.ngo", "password": "password123", "organisation_name": "New Org",
        "contact_person": "Someone", "category": "ngo", "operating_area": "West Bengaluru"})
    assert r.status_code == 201, r.text
    user = r.json()["user"]
    assert user["organisation_status"] == "pending"
    headers = {"Authorization": f"Bearer {r.json()['access_token']}"}
    assert api.client.get("/api/batches", headers=headers).status_code == 403
