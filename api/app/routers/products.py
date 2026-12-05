"""Maker product creation."""
from fastapi import APIRouter, Depends, File, UploadFile

from ..db import get_conn
from ..errors import forbidden, not_found
from ..schemas import ProductCreate
from ..security import CurrentUser, require_roles
from ..services.audit import audit
from ..services import hub_stock
from ..services.products import create_product
from ..services.uploads import save_image

router = APIRouter(prefix="/api", tags=["products"])
maker_only = require_roles("maker")


@router.get("/maker/processing-batches")
def my_processed_material(user: CurrentUser = Depends(maker_only), conn=Depends(get_conn)):
    return conn.execute(
        """SELECT pb.code, pb.usable_g, pb.rejected_g, pb.completed_at, r.code AS request_code, r.title,
                  pb.usable_g - COALESCE((SELECT sum(material_used_g) FROM products p
                      WHERE p.processing_batch_id = pb.id AND p.status <> 'archived'), 0)::int AS remaining_g
           FROM processing_batches pb
           JOIN collection_batches b ON b.id = pb.collection_batch_id
           JOIN material_requests r ON r.id = b.request_id
           WHERE pb.status = 'completed' AND (r.maker_id = %s OR %s)
           ORDER BY pb.completed_at DESC""",
        (user.id, user.is_admin),
    ).fetchall()


@router.get("/hub-stock")
def list_hub_stock(user: CurrentUser = Depends(maker_only), conn=Depends(get_conn)):
    return hub_stock.hub_stock(conn, user.id)


@router.post("/hub-stock/{request_code}/claim")
def claim_hub_stock(request_code: str, user: CurrentUser = Depends(maker_only), conn=Depends(get_conn)):
    return hub_stock.claim(conn, user, request_code)


@router.post("/products", status_code=201)
def new_product(body: ProductCreate, user: CurrentUser = Depends(maker_only), conn=Depends(get_conn)):
    return create_product(conn, user, body)


@router.post("/products/{code}/photo")
def product_photo(code: str, file: UploadFile = File(...), user: CurrentUser = Depends(maker_only),
                  conn=Depends(get_conn)):
    row = conn.execute("SELECT maker_id FROM products WHERE code = %s FOR UPDATE", (code,)).fetchone()
    if row is None:
        raise not_found("Product not found")
    if not user.is_admin and row["maker_id"] != user.id:
        raise forbidden("This product belongs to another maker")
    name = save_image(file)
    conn.execute("UPDATE products SET photo_path = %s WHERE code = %s", (name, code))
    audit(conn, user.id, "product.photo", "product", code, {})
    return {"code": code, "photo_path": name}


@router.get("/maker/products")
def my_products(user: CurrentUser = Depends(maker_only), conn=Depends(get_conn)):
    return conn.execute(
        """SELECT p.code, p.title, p.product_type, p.status, p.quantity, p.material_used_g, p.photo_path,
                  p.created_at, pb.code AS processing_code, p.price_inr, p.units_sold
           FROM products p JOIN processing_batches pb ON pb.id = p.processing_batch_id
           WHERE p.maker_id = %s ORDER BY p.created_at DESC""",
        (user.id,),
    ).fetchall()
