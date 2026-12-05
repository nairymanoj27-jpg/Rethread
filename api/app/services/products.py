"""Finished products linked to a completed processing batch."""
import psycopg

from ..codes import new_code
from ..errors import bad_request, conflict, forbidden, not_found
from ..security import CurrentUser
from .audit import audit


def _material_in_use(conn: psycopg.Connection, processing_batch_id) -> int:
    """Grams of a processing batch already claimed by non-archived products."""
    return conn.execute(
        "SELECT COALESCE(sum(material_used_g), 0)::int AS g FROM products WHERE processing_batch_id = %s "
        "AND status <> 'archived'", (processing_batch_id,)).fetchone()["g"]


def create_product(conn: psycopg.Connection, user: CurrentUser, body, code: str | None = None,
                   is_demo: bool = False) -> dict:
    pb = conn.execute(
        """SELECT pb.*, r.maker_id FROM processing_batches pb
           JOIN collection_batches cb ON cb.id = pb.collection_batch_id
           JOIN material_requests r ON r.id = cb.request_id
           WHERE pb.code = %s FOR UPDATE OF pb""",
        (body.processing_code,),
    ).fetchone()
    if pb is None:
        raise not_found("Processing batch not found")
    if not user.is_admin and pb["maker_id"] != user.id:
        raise forbidden("You can only create products from material processed for your own requests")
    if pb["status"] != "completed":
        raise conflict("Processing must be completed before a product can be created")
    available = pb["usable_g"] - _material_in_use(conn, pb["id"])
    if body.material_used_g > available:
        raise bad_request(f"Only {available} g of usable material remains in {pb['code']}")
    row = conn.execute(
        """INSERT INTO products (code, maker_id, processing_batch_id, title, product_type, description,
                                 care_instructions, quantity, material_used_g, status, published_at, is_demo,
                                 price_inr, artisan_note)
           VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, CASE WHEN %s THEN now() END, %s, %s, %s)
           RETURNING code, status""",
        (code or new_code("PDB"), pb["maker_id"], pb["id"], body.title, body.product_type, body.description,
         body.care_instructions, body.quantity, body.material_used_g,
         "published" if body.publish else "draft", body.publish, is_demo, body.price_inr, body.artisan_note),
    ).fetchone()
    audit(conn, user.id, "product.created", "product", row["code"],
          {"processing": pb["code"], "material_used_g": body.material_used_g})
    return {"code": row["code"], "status": row["status"], "processing_code": pb["code"]}


def set_product_status(conn: psycopg.Connection, user: CurrentUser, code: str, status: str) -> dict:
    current = conn.execute(
        """SELECT p.status, p.material_used_g, pb.id AS pb_id, pb.code AS pb_code, pb.usable_g
           FROM products p JOIN processing_batches pb ON pb.id = p.processing_batch_id
           WHERE p.code = %s FOR UPDATE OF p, pb""",
        (code,),
    ).fetchone()
    if current is None:
        raise not_found("Product not found")
    # Archiving frees the product's material; bringing it back must not over-use the batch,
    # because another product may have claimed those grams in the meantime.
    if current["status"] == "archived" and status != "archived":
        available = current["usable_g"] - _material_in_use(conn, current["pb_id"])
        if current["material_used_g"] > available:
            raise conflict(f"Only {available} g of usable material remains in {current['pb_code']}; "
                           f"this product needs {current['material_used_g']} g")
    row = conn.execute(
        """UPDATE products SET status = %s,
               published_at = CASE WHEN %s = 'published' THEN COALESCE(published_at, now()) ELSE published_at END
           WHERE code = %s RETURNING code, status""",
        (status, status, code),
    ).fetchone()
    audit(conn, user.id, f"product.{status}", "product", code, {})
    return row
