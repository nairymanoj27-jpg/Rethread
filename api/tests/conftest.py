"""Test setup.

Tests run inside the api container against a SEPARATE database
(rethread_test) that is dropped and rebuilt from db/init/*.sql at the start of
every test session. Your demo database is never touched. Each test starts from
the same deterministic demo seed.
"""
import glob
import os

import psycopg
import pytest

_base, _name = os.environ["DATABASE_URL"].rsplit("/", 1)
TEST_DB = "rethread_test"
os.environ["DATABASE_URL"] = f"{_base}/{TEST_DB}"
os.environ["DEMO_MODE"] = "true"
os.environ["UPLOAD_DIR"] = "/tmp/rethread-test-uploads"


def _rebuild_database() -> None:
    with psycopg.connect(f"{_base}/postgres", autocommit=True) as admin:
        admin.execute(f"DROP DATABASE IF EXISTS {TEST_DB} WITH (FORCE)")
        admin.execute(f"CREATE DATABASE {TEST_DB}")
    sql_dir = os.getenv("SQL_DIR", "/db/init")
    with psycopg.connect(os.environ["DATABASE_URL"], autocommit=True) as conn:
        for path in sorted(glob.glob(os.path.join(sql_dir, "*.sql"))):
            with open(path, encoding="utf-8") as fh:
                conn.execute(fh.read())


_rebuild_database()

from fastapi.testclient import TestClient  # noqa: E402

from app import db  # noqa: E402
from app.main import app  # noqa: E402
from app.seed import reset_and_seed  # noqa: E402

COTTON_REQUEST = {
    "title": "Patchwork Tote Bag Material",
    "intended_use": "Patchwork tote bag",
    "preferred_fabric": "cotton",
    "preferred_colours": ["blue", "red"],
    "preferred_formats": ["large_patch", "medium_patch"],
    "acceptable_conditions": ["clean_dry"],
    "required_g": 5000,
    "tolerance_pct": 10,
}


class Api:
    """Thin wrapper: api.post("ngo2", "/api/requests", json=...)."""

    def __init__(self, client: TestClient):
        self.client = client
        self._tokens: dict[str, str] = {}

    def token(self, username: str) -> str:
        if username not in self._tokens:
            r = self.client.post("/api/auth/login", json={"username": username, "password": "demo1234"})
            assert r.status_code == 200, r.text
            self._tokens[username] = r.json()["access_token"]
        return self._tokens[username]

    def _headers(self, username):
        return {"Authorization": f"Bearer {self.token(username)}"} if username else {}

    def get(self, username, url, **kw):
        return self.client.get(url, headers=self._headers(username), **kw)

    def post(self, username, url, json=None, **kw):
        return self.client.post(url, headers=self._headers(username), json=json, **kw)

    def patch(self, username, url, json=None):
        return self.client.patch(url, headers=self._headers(username), json=json)


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture(scope="session")
def _api(client):
    return Api(client)


@pytest.fixture
def api(_api):
    """Fresh deterministic demo data for every test (user IDs are stable, so tokens stay valid)."""
    with db.pool.connection() as conn:
        reset_and_seed(conn)
    return _api


def sql(query: str, params=()):
    with db.pool.connection() as conn:
        return conn.execute(query, params).fetchall()


def lot_code_of(seller: str, fabric: str = "cotton", condition: str = "clean_dry", colour: str | None = None) -> str:
    rows = sql("""SELECT l.code FROM material_lots l JOIN users u ON u.id = l.seller_id
                  WHERE u.username = %s AND l.fabric_family = %s AND l.condition = %s
                    AND (%s::text IS NULL OR l.colour = %s)
                    AND l.status <> 'collected'  -- skip lots used up by the seeded marketplace history
               """, (seller, fabric, condition, colour, colour))
    assert len(rows) == 1, rows
    return rows[0]["code"]


DEMO_SOURCES = (("household", None), ("tailor", "red"), ("tailor", "blue"))


def demo_source_codes() -> list[str]:
    return [lot_code_of(s, colour=c) for s, c in DEMO_SOURCES]


def register_maker(api: "Api", username: str = "maker.two") -> str:
    """A second maker for cross-ownership tests (the seed has only NGO 2 as maker)."""
    r = api.client.post("/api/auth/register", json={
        "account_type": "maker", "username": username, "password": "demo1234", "name": "Second Maker", "consent": True,
        "maker_type": "artist", "locality": "Vijayanagar"})
    assert r.status_code == 201, r.text
    api._tokens[username] = r.json()["access_token"]
    return username


def new_cotton_request(api: Api, maker: str = "ngo2", **overrides) -> str:
    r = api.post(maker, "/api/requests", json={**COTTON_REQUEST, **overrides})
    assert r.status_code == 201, r.text
    return r.json()["code"]


def run_demo_flow(api: Api, stage: str = "product") -> dict:
    """Drives the exact demo scenario through the HTTP API up to `stage`."""
    out: dict = {}
    code = new_cotton_request(api)
    out["request"] = code
    alloc = api.post("ngo2", f"/api/requests/{code}/allocate").json()
    out["allocation"] = alloc
    batch_code = alloc["collection"]["batch_code"]
    out["batch"] = batch_code
    if stage == "batch":
        return out
    batch = api.get("collector1", f"/api/batches/{batch_code}").json()
    collected = {}
    for stop in batch["stops"]:
        actual = stop["planned_g"] - 150 if stop["planned_g"] == 2000 else stop["planned_g"]
        r = api.post("collector1", f"/api/batches/{batch_code}/stops/{stop['id']}/collect",
                     json={"actual_g": actual, "observed_condition": "clean_dry",
                           "discrepancy_reason": "Supplier estimate was high" if actual != stop["planned_g"] else None})
        assert r.status_code == 200, r.text
        collected[stop["id"]] = actual
    if stage == "collected":
        return out
    for stop_id, actual in collected.items():
        r = api.post("ngo1", f"/api/batches/{batch_code}/stops/{stop_id}/receive",
                     json={"received_g": actual - 30, "received_condition": "clean_dry",
                           "inspection_notes": "Dry, sorted"})
        assert r.status_code == 200, r.text
    fin = api.post("ngo1", f"/api/batches/{batch_code}/finalize-receiving")
    assert fin.status_code == 200, fin.text
    out["processing"] = fin.json()["processing_code"]
    if stage == "received":
        return out
    detail = api.get("ngo1", f"/api/processing/{out['processing']}").json()
    inputs = []
    for i in detail["inputs"]:
        rejected, loss = 250, 70
        inputs.append({"input_id": i["id"], "usable_g": i["input_g"] - rejected - loss, "rejected_g": rejected,
                       "loss_g": loss, "rejection_reasons": ["stained"], "verified_fabric": "cotton"})
    r = api.post("ngo1", f"/api/processing/{out['processing']}/complete",
                 json={"inputs": inputs, "notes": "Sorted and pressed"})
    assert r.status_code == 200, r.text
    out["processed"] = r.json()
    if stage == "processed":
        return out
    r = api.post("ngo2", "/api/products", json={
        "processing_code": out["processing"], "title": "Patchwork Tote Bag", "product_type": "patchwork_bag",
        "description": "Tote made from three recovered cotton sources", "care_instructions": "Hand wash",
        "quantity": 4, "material_used_g": 3000})
    assert r.status_code == 201, r.text
    out["product"] = r.json()["code"]
    return out
