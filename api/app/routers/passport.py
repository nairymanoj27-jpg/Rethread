"""Public, unauthenticated endpoints.

Product and passport data come ONLY from the public_product_passport view,
which contains no private supplier, collector or internal identifiers.
"""
import psycopg
from fastapi import APIRouter, Depends
from fastapi.responses import FileResponse

from ..db import get_conn
from ..errors import not_found
from ..services import uploads
from ..services.impact import impact_report, recorded_totals

router = APIRouter(prefix="/api", tags=["public"])

LIST_FIELDS = ("product_code, title, product_type, description, photo_path, quantity, material_used_g, "
               "is_demo, published_at, fabric_families, source_count, processing_verification, hub_locality")


@router.get("/public/products")
def public_products(conn: psycopg.Connection = Depends(get_conn)):
    return conn.execute(f"SELECT {LIST_FIELDS} FROM public_product_passport ORDER BY published_at DESC").fetchall()


def _milestones(p: dict) -> list[dict]:
    steps = [
        ("Material request matched and collection scheduled", p["collection_scheduled_at"], p["collection_code"]),
        ("Collector assigned" + (" (demo collector)" if p["collector_is_demo"] else ""),
         p["collection_assigned_at"], p["collection_code"]),
        ("Material collected from sources", p["collection_collected_at"], p["collection_code"]),
        (f"Received and inspected at {p['hub_name']}", p["hub_received_at"], p["collection_code"]),
        ("Processing started", p["processing_started_at"], p["processing_code"]),
        ("Processing completed and material verified", p["processing_completed_at"], p["processing_code"]),
        ("Finished product published", p["published_at"], p["product_code"]),
    ]
    return [{"label": label, "at": at, "reference": ref} for label, at, ref in steps if at is not None]


@router.get("/public/passport/{code}")
def passport(code: str, conn: psycopg.Connection = Depends(get_conn)):
    p = conn.execute("SELECT * FROM public_product_passport WHERE product_code = %s", (code.upper(),)).fetchone()
    if p is None:
        raise not_found("No published product with this code")
    return {
        "product": {k: p[k] for k in ("product_code", "title", "product_type", "description", "care_instructions",
                                      "photo_path", "quantity", "material_used_g", "is_demo", "published_at",
                                      "maker_type", "intended_use")},
        "material": {
            "fabric_families": p["fabric_families"] or [],
            "verification_levels": p["verification_levels"] or [],
            "processing_verification": p["processing_verification"],
            "source_count": p["source_count"],
            "allocated_g": p["allocated_g"],
            "collected_g": p["collected_g"],
            "received_g": p["received_g"],
            "processing_input_g": p["processing_input_g"],
            "usable_g": p["usable_g"],
            "rejected_g": p["rejected_g"],
            "loss_g": p["loss_g"],
            "sources": p["sources"] or [],
        },
        "journey": {
            "collection_code": p["collection_code"],
            "processing_code": p["processing_code"],
            "hub_name": p["hub_name"],
            "hub_locality": p["hub_locality"],
            "hub_is_demo": p["hub_is_demo"],
            "organisation_name": p["organisation_name"],
            "organisation_is_demo": p["organisation_is_demo"],
            "collector_label": "Demo collector" if p["collector_is_demo"] else "Registered collector",
            "milestones": _milestones(p),
        },
        "disclaimer": ("Fabric types are supplier-declared unless marked processor verified. Weights are recorded "
                       "measurements at each stage. Sources are described at locality level to protect privacy. "
                       "No carbon or water savings are claimed."),
    }


@router.get("/public/stats")
def public_stats(conn: psycopg.Connection = Depends(get_conn)):
    return recorded_totals(conn)


@router.get("/public/impact")
def public_impact(conn: psycopg.Connection = Depends(get_conn)):
    """Aggregates only: no names, addresses or per-person figures."""
    return impact_report(conn)


@router.get("/uploads/{name}")
def serve_upload(name: str):
    path = uploads.resolve(name)
    if path is None:
        raise not_found("File not found")
    return FileResponse(path, headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "public, max-age=86400"})
