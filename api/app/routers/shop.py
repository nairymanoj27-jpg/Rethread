"""Marketplace: public storefront, guest checkout with simulated payment, and maker sales."""
import psycopg
from fastapi import APIRouter, Depends

from ..db import get_conn
from ..errors import forbidden, not_found
from ..schemas import OrderCreate, ProductListingBody
from ..security import CurrentUser, require_roles
from ..services import shop
from ..services.audit import audit

router = APIRouter(prefix="/api", tags=["shop"])
maker_only = require_roles("maker")


@router.get("/shop/products")
def storefront(type: str | None = None, q: str | None = None, conn: psycopg.Connection = Depends(get_conn)):
    return shop.list_products(conn, type, q)


@router.get("/shop/products/{code}")
def storefront_product(code: str, conn: psycopg.Connection = Depends(get_conn)):
    return shop.get_product(conn, code)


@router.post("/shop/orders", status_code=201)
def place_order(body: OrderCreate, conn: psycopg.Connection = Depends(get_conn)):
    return shop.create_order(conn, body)


@router.get("/shop/orders/{code}")
def order_status(code: str, conn: psycopg.Connection = Depends(get_conn)):
    return shop.order_summary(conn, code)


@router.post("/shop/orders/{code}/pay")
def pay(code: str, conn: psycopg.Connection = Depends(get_conn)):
    return shop.pay_order(conn, code)


@router.post("/shop/orders/{code}/cancel")
def cancel(code: str, conn: psycopg.Connection = Depends(get_conn)):
    return shop.cancel_unpaid_order(conn, code)


@router.get("/maker/sales")
def my_sales(user: CurrentUser = Depends(maker_only), conn=Depends(get_conn)):
    return shop.maker_sales(conn, user.id)


@router.post("/maker/sales/{order_code}/ship")
def ship(order_code: str, user: CurrentUser = Depends(maker_only), conn=Depends(get_conn)):
    return shop.ship_items(conn, order_code, user.id, user.id)


@router.patch("/products/{code}/listing")
def update_listing(code: str, body: ProductListingBody, user: CurrentUser = Depends(maker_only),
                   conn=Depends(get_conn)):
    row = conn.execute("SELECT maker_id FROM products WHERE code = %s FOR UPDATE", (code,)).fetchone()
    if row is None:
        raise not_found("Product not found")
    if not user.is_admin and row["maker_id"] != user.id:
        raise forbidden("This product belongs to another maker")
    result = shop.set_listing(conn, code, body.price_inr, body.artisan_note)
    audit(conn, user.id, "product.listing", "product", code, body.model_dump(exclude_none=True))
    return result
