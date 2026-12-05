"""Recorded-weight totals.

We only report weights that were actually recorded in the system (listed,
reserved, collected, received, usable). We deliberately do NOT convert these
into carbon or water savings: there is no verified methodology behind such a
conversion in this prototype.
"""
import psycopg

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
