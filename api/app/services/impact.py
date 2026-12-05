"""Recorded-weight totals.

We only report weights that were actually recorded in the system (listed,
reserved, collected, received, usable). We deliberately do NOT convert these
into carbon or water savings: there is no verified methodology behind such a
conversion in this prototype.
"""
import psycopg

from .pricing import inr, rate_card

DISCLAIMER = ("Figures are recorded weights only. No carbon or water savings are claimed. "
              "Includes demonstration data.")


def recorded_totals(conn: psycopg.Connection) -> dict:
    row = conn.execute(
        """SELECT
             (SELECT COALESCE(sum(estimated_g), 0) FROM material_lots WHERE status <> 'withdrawn')::bigint AS listed_g,
             (SELECT COALESCE(sum(available_g), 0) FROM material_lots
                WHERE status IN ('available','partially_reserved'))::bigint AS available_g,
             (SELECT COALESCE(sum(allocated_g), 0) FROM allocations WHERE status IN ('reserved','in_collection'))::bigint AS reserved_g,
             (SELECT COALESCE(sum(actual_g), 0) FROM collection_stops WHERE status = 'collected')::bigint AS collected_g,
             (SELECT COALESCE(sum(received_g), 0) FROM collection_stops)::bigint AS received_g,
             (SELECT COALESCE(sum(usable_g), 0) FROM processing_batches WHERE status = 'completed')::bigint AS usable_g,
             (SELECT COALESCE(sum(rejected_g), 0) FROM processing_batches WHERE status = 'completed')::bigint AS rejected_g,
             (SELECT count(*) FROM products WHERE status = 'published')::int AS published_products"""
    ).fetchone()
    return {**{k: int(v) for k, v in row.items()}, "disclaimer": DISCLAIMER}


def impact_report(conn: psycopg.Connection) -> dict:
    """Public impact page: who took part and what they earned, from hub-confirmed weights only."""
    stops = conn.execute(
        """SELECT s.received_g, l.seller_id, sp.category
           FROM collection_stops s JOIN material_lots l ON l.id = s.lot_id
           JOIN seller_profiles sp ON sp.user_id = l.seller_id
           WHERE s.received_g IS NOT NULL"""
    ).fetchall()
    by_category: dict[str, dict] = {}
    for s in stops:
        # No rupees per category: with one household in a category that would publish a person's income.
        c = by_category.setdefault(s["category"], {"category": s["category"], "sellers": set(), "received_g": 0})
        c["sellers"].add(s["seller_id"])
        c["received_g"] += s["received_g"]
    categories = sorted(({**c, "sellers": len(c["sellers"])} for c in by_category.values()),
                        key=lambda c: -c["received_g"])
    batches = conn.execute(
        """SELECT count(*)::int AS n, COALESCE(avg(src), 0)::float AS avg_sources FROM (
             SELECT count(*) AS src FROM collection_stops s JOIN collection_batches b ON b.id = s.batch_id
             WHERE b.status IN ('received','completed') AND s.status = 'collected' GROUP BY b.id) t"""
    ).fetchone()
    totals = recorded_totals(conn)
    received = totals["received_g"]
    return {
        "totals": totals,
        "suppliers_paid": len({s["seller_id"] for s in stops}),
        "supplier_income_inr": sum(inr(s["received_g"], "supplier") for s in stops),
        "partner_income_inr": sum(inr(s["received_g"], "partner") for s in stops),
        "by_supplier_category": categories,
        "completed_collections": batches["n"],
        "avg_sources_per_collection": round(batches["avg_sources"], 1),
        "usable_share_pct": round(100 * totals["usable_g"] / received) if received else None,
        "pricing": rate_card(),
    }
