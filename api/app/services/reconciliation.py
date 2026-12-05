"""Inventory reconciliation checks.

Invariant: for every lot, allocated_g == SUM(inventory_events.allocated_delta_g)
== SUM(active allocations). The lot_inventory_reconciliation view computes
all three; this service reports any lot where they disagree.
"""
import psycopg


def inventory_reconciliation(conn: psycopg.Connection) -> dict:
    rows = conn.execute("SELECT * FROM lot_inventory_reconciliation ORDER BY code").fetchall()
    bad = [{k: v for k, v in r.items() if k != "id"} for r in rows if not r["consistent"]]
    negative = conn.execute("SELECT count(*) AS n FROM material_lots WHERE available_g < 0").fetchone()["n"]
    return {
        "lots_checked": len(rows),
        "inconsistent_lots": bad,
        "negative_stock_lots": negative,
        "ok": not bad and negative == 0,
    }
