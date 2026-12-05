"""Concurrent allocation must never over-reserve stock."""
import threading

import psycopg
import pytest
from conftest import new_cotton_request, register_maker, sql

from app import db
from app.security import load_user
from app.services.allocation import allocate_request


def _run_parallel(jobs):
    barrier = threading.Barrier(len(jobs))
    results, errors = [None] * len(jobs), []

    def worker(i, username, code):
        try:
            with db.pool.connection() as conn:
                user = load_user(conn, conn.execute("SELECT id FROM users WHERE username = %s", (username,)).fetchone()["id"])
                barrier.wait()
                results[i] = allocate_request(conn, code, user)
        except Exception as exc:  # pragma: no cover - surfaced by the assertion below
            errors.append(exc)

    threads = [threading.Thread(target=worker, args=(i, u, c)) for i, (u, c) in enumerate(jobs)]
    for t in threads:
        t.start()
    for t in threads:
        t.join(timeout=30)
    assert not errors, errors
    return results


def _assert_inventory_consistent():
    over = sql("SELECT code FROM material_lots WHERE allocated_g > estimated_g OR available_g < 0")
    assert over == []
    rec = sql("SELECT count(*) AS n FROM lot_inventory_reconciliation WHERE NOT consistent")[0]["n"]
    assert rec == 0


def test_two_makers_compete_for_same_lots(api):
    a = new_cotton_request(api, maker="ngo2", tolerance_pct=0)
    other = register_maker(api)
    b = new_cotton_request(api, maker=other, tolerance_pct=0)
    results = _run_parallel([("ngo2", a), (other, b)])
    total = sum(r["allocated_g"] for r in results)
    # Only 9,000 g of clean, eligible cotton exists in the seed.
    assert total == 9000
    assert sorted(r["allocated_g"] for r in results) == [4000, 5000]
    # No lot gave more grams than it has, across both requests.
    per_lot = sql("""SELECT l.code, l.estimated_g, sum(a.allocated_g) AS g FROM allocations a
                     JOIN material_lots l ON l.id = a.lot_id WHERE a.status = 'reserved'
                     GROUP BY l.code, l.estimated_g""")
    assert all(row["g"] <= row["estimated_g"] for row in per_lot)
    _assert_inventory_consistent()


def test_double_click_same_request_reserves_once(api):
    code = new_cotton_request(api)
    results = _run_parallel([("ngo2", code)] * 5)
    assert sum(len(r["new_allocations"]) for r in results) == 3
    assert sum(1 for r in results if r["idempotent_repeat"]) == 4
    req = sql("SELECT allocated_g FROM material_requests WHERE code = %s", (code,))[0]
    assert req["allocated_g"] == 5000
    _assert_inventory_consistent()


def test_database_constraint_blocks_over_reservation(api):
    with pytest.raises(psycopg.errors.CheckViolation):
        with db.pool.connection() as conn:
            conn.execute("UPDATE material_lots SET allocated_g = estimated_g + 1 WHERE fabric_family = 'cotton'")


def test_inventory_ledger_is_append_only(api):
    with pytest.raises(psycopg.errors.CheckViolation):
        with db.pool.connection() as conn:
            conn.execute("UPDATE inventory_events SET quantity_g = 0")
    with pytest.raises(psycopg.errors.CheckViolation):
        with db.pool.connection() as conn:
            conn.execute("DELETE FROM audit_log")
