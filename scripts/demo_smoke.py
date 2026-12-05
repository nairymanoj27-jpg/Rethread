"""End-to-end smoke test of the exact hackathon demo scenario over HTTP.

Uses only the Python standard library. Run against a running stack:

    python scripts/demo_smoke.py --base http://localhost:5173 --reset

--reset first restores the deterministic demo data (admin demo reset) and
--reset-after restores it again at the end so the live demo starts clean.
"""
import argparse
import json
import sys
import urllib.error
import urllib.request

PASSWORD = "demo1234"


class Client:
    def __init__(self, base: str):
        self.base = base.rstrip("/")
        self.tokens: dict[str, str] = {}

    def call(self, method: str, path: str, user: str | None = None, body=None, expect: int | None = 200):
        headers = {"Content-Type": "application/json"}
        if user:
            headers["Authorization"] = f"Bearer {self.token(user)}"
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(self.base + path, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req) as res:
                status, payload = res.status, res.read()
        except urllib.error.HTTPError as err:
            status, payload = err.code, err.read()
        result = json.loads(payload) if payload else None
        if expect is not None and status != expect:
            raise SystemExit(f"FAIL {method} {path} as {user}: expected {expect}, got {status}: {result}")
        return result

    def token(self, user: str) -> str:
        if user not in self.tokens:
            r = self.call("POST", "/api/auth/login", body={"username": user, "password": PASSWORD})
            self.tokens[user] = r["access_token"]
        return self.tokens[user]


def step(msg: str) -> None:
    print(f"  ✓ {msg}")


def main() -> None:
    # Windows consoles default to cp1252, which cannot print the check marks below.
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://localhost:5173")
    ap.add_argument("--reset", action="store_true")
    ap.add_argument("--reset-after", action="store_true")
    args = ap.parse_args()
    c = Client(args.base)

    print("Rethread demo smoke test against", args.base)
    if args.reset:
        c.call("POST", "/api/admin/demo/reset", "admin", {"confirm": "RESET"})
        step("demo data reset")

    for user, home in [("household", "/api/seller/summary"), ("tailor", "/api/seller/summary"), ("ngo2", "/api/maker/summary"), ("ngo3", "/api/maker/summary"),
                       ("ngo1", "/api/ngo/summary"), ("collector1", "/api/batches"), ("collector2", "/api/batches"),
                       ("ngo1", "/api/processing"), ("admin", "/api/admin/overview")]:
        c.call("GET", home, user)
    step("all eight demo accounts log in and reach their dashboards")
    c.call("GET", "/api/admin/overview", "ngo2", expect=403)
    step("maker blocked from admin API (403)")

    req = c.call("POST", "/api/requests", "ngo2", {
        "title": "Patchwork Tote Bag Material", "intended_use": "Patchwork tote bag", "preferred_fabric": "cotton",
        "preferred_colours": ["blue", "red"], "preferred_formats": ["large_patch", "medium_patch"],
        "acceptable_conditions": ["clean_dry"], "required_g": 5000, "tolerance_pct": 10}, expect=201)["code"]
    step(f"maker created request {req} for 5,000 g cotton")

    m = c.call("GET", f"/api/requests/{req}/matches", "ngo2")
    planned = sorted(x["planned_g"] for x in m["matches"] if x["planned_g"])
    assert planned == [1000, 2000, 2000], planned
    assert "pickup_address" not in json.dumps(m) and "+91" not in json.dumps(m)
    step(f"matching planned {planned} g from {len(planned)} lots, {m['excluded_count']} lots excluded with reasons")

    alloc = c.call("POST", f"/api/requests/{req}/allocate", "ngo2")
    assert alloc["allocated_g"] == 5000 and alloc["collection"]["assignment"]["assigned"], alloc
    batch = alloc["collection"]["batch_code"]
    step(f"reserved 5,000 g transactionally; batch {batch}: {alloc['collection']['assignment']['note']}")
    again = c.call("POST", f"/api/requests/{req}/allocate", "ngo2")
    assert again["idempotent_repeat"] and again["allocated_g"] == 5000
    step("second allocate call is idempotent")

    other = c.call("POST", "/api/requests", "ngo2", {
        "title": "Competing request", "intended_use": "Test", "preferred_fabric": "cotton",
        "preferred_colours": ["blue", "red"], "required_g": 5000}, expect=201)["code"]
    o = c.call("POST", f"/api/requests/{other}/allocate", "ngo2")
    taken = {a["lot_code"]: a["allocated_g"] for a in o["new_allocations"]}
    mine = {x["lot_code"]: x for x in m["matches"] if x["planned_g"]}
    for lot, grams in taken.items():  # it may only take what the first request left over
        if lot in mine:
            assert grams <= mine[lot]["available_g"] - mine[lot]["planned_g"], "competing request took reserved grams"
    c.call("POST", f"/api/requests/{other}/cancel", "ngo2")
    step(f"competing request could not touch reserved grams (got {o['allocated_g']} g of leftovers), then cancelled")

    b = c.call("GET", f"/api/batches/{batch}", "collector1")
    assert b["route"]["label"] == "Suggested route (nearest-neighbour heuristic)"
    for s in b["stops"]:
        actual = 1850 if s["planned_g"] == 2000 else s["planned_g"]
        c.call("POST", f"/api/batches/{batch}/stops/{s['id']}/arrive", "collector1")
        c.call("POST", f"/api/batches/{batch}/stops/{s['id']}/collect", "collector1", {
            "actual_g": actual, "observed_condition": "clean_dry",
            "discrepancy_reason": "Supplier estimate was high" if actual != s["planned_g"] else None})
    step("collector recorded actual weights at 3 stops")

    b = c.call("GET", f"/api/batches/{batch}", "ngo1")
    for s in b["stops"]:
        c.call("POST", f"/api/batches/{batch}/stops/{s['id']}/receive", "ngo1", {
            "received_g": s["actual_g"] - 30, "received_condition": "clean_dry", "inspection_notes": "Dry and sorted"})
    prc = c.call("POST", f"/api/batches/{batch}/finalize-receiving", "ngo1")["processing_code"]
    step(f"hub recorded received weights; processing batch {prc} created")

    p = c.call("GET", f"/api/processing/{prc}", "ngo1")
    inputs = [{"input_id": i["id"], "usable_g": i["input_g"] - 320, "rejected_g": 250, "loss_g": 70,
               "rejection_reasons": ["stained"], "verified_fabric": "cotton"} for i in p["inputs"]]
    done = c.call("POST", f"/api/processing/{prc}/complete", "ngo1", {"inputs": inputs})
    assert done["input_g"] == done["usable_g"] + done["rejected_g"] + done["loss_g"]
    step(f"processor: input {done['input_g']} = usable {done['usable_g']} + rejected {done['rejected_g']} + loss {done['loss_g']}")

    prod = c.call("POST", "/api/products", "ngo2", {
        "processing_code": prc, "title": "Patchwork Tote Bag", "product_type": "patchwork_bag",
        "description": "Tote bag from three recovered cotton sources", "quantity": 3, "material_used_g": 2400}, expect=201)["code"]
    step(f"maker created product {prod}")

    pp = c.call("GET", f"/api/public/passport/{prod}")
    text = json.dumps(pp)
    for secret in ("pickup_address", "+91", "Demo address", "Arjun", "Asha", "Ravi Tailors", "seller_id"):
        assert secret not in text, secret
    mat = pp["material"]
    step(f"public passport: {mat['source_count']} sources, allocated {mat['allocated_g']} → collected {mat['collected_g']} "
         f"→ received {mat['received_g']} → usable {mat['usable_g']}; no private data")

    rec = c.call("GET", "/api/admin/reconciliation", "admin")
    assert rec["ok"], rec
    step("inventory reconciliation consistent")

    if args.reset_after:
        c.call("POST", "/api/admin/demo/reset", "admin", {"confirm": "RESET"})
        step("demo data reset for the live presentation")
    print("ALL CHECKS PASSED")


if __name__ == "__main__":
    try:
        main()
    except AssertionError as exc:
        print("ASSERTION FAILED:", exc)
        sys.exit(1)
