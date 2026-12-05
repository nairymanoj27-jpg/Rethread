"""Marketplace orders with simulated payment.

Safety properties (same approach as material allocation):
* Every product in an order is locked (FOR UPDATE) in id order, so two buyers
  racing for the last unit queue up instead of both getting it.
* Stock is reserved by raising products.units_sold when the order is placed;
  the products_stock_bounds CHECK makes overselling impossible.
* An unpaid UPI order can be cancelled, which returns its units.

Payment is SIMULATED: no card data is collected and no money moves. A real
deployment would swap pay_order() for a payment-gateway webhook.
"""
import psycopg

from ..codes import new_code
from ..errors import conflict, not_found
from ..schemas import OrderCreate
from .audit import audit

# Public listing: only the passport view (no private columns) plus sale fields.
LISTING_SQL = """
SELECT v.product_code AS code, v.title, v.product_type, v.description, v.photo_path, v.is_demo,
       v.fabric_families, v.source_count, v.processing_verification, v.hub_locality, v.published_at,
       p.price_inr, p.quantity - p.units_sold AS available, p.artisan_note,
       COALESCE(mp.organisation_name, 'Independent maker') AS maker_name
FROM public_product_passport v
JOIN products p ON p.code = v.product_code
LEFT JOIN maker_profiles mp ON mp.user_id = p.maker_id
WHERE p.price_inr IS NOT NULL
"""


def list_products(conn: psycopg.Connection, product_type: str | None, q: str | None) -> list[dict]:
    return conn.execute(
        LISTING_SQL + """ AND (%s::text IS NULL OR v.product_type = %s)
                          AND (%s::text IS NULL OR v.title ILIKE '%%' || %s || '%%'
                               OR mp.organisation_name ILIKE '%%' || %s || '%%')
                          ORDER BY (p.quantity - p.units_sold = 0), v.published_at DESC""",
        (product_type, product_type, q, q, q),
    ).fetchall()


def get_product(conn: psycopg.Connection, code: str) -> dict:
    row = conn.execute(LISTING_SQL + " AND v.product_code = %s", (code.upper(),)).fetchone()
    if row is None:
        raise not_found("This product is not for sale")
    return row


def create_order(conn: psycopg.Connection, body: OrderCreate) -> dict:
    lines: dict[str, int] = {}
    for line in body.items:  # merge duplicate lines for the same product
        lines[line.code.upper()] = lines.get(line.code.upper(), 0) + line.quantity
    with conn.transaction():
        products = conn.execute(
            """SELECT id, code, title, maker_id, price_inr, quantity - units_sold AS available, status
               FROM products WHERE code = ANY(%s) ORDER BY id FOR UPDATE""",
            (list(lines),),
        ).fetchall()
        if len(products) != len(lines):
            raise not_found("One of the products in your cart no longer exists")
        for p in products:
            if p["status"] != "published" or p["price_inr"] is None:
                raise conflict(f"{p['title']} is no longer for sale")
            if lines[p["code"]] > p["available"]:
                raise conflict(f"Only {p['available']} of {p['title']} left in stock")
        total = sum(p["price_inr"] * lines[p["code"]] for p in products)
        cod = body.payment_method == "cod"
        order = conn.execute(
            """INSERT INTO orders (code, buyer_name, buyer_phone, buyer_email, address_line, city, pincode,
                   payment_method, status, total_inr, consent_at)
               VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, now()) RETURNING id, code""",
            (new_code("ORD"), body.buyer_name, body.buyer_phone, body.buyer_email, body.address_line, body.city,
             body.pincode, body.payment_method, "placed" if cod else "awaiting_payment", total),
        ).fetchone()
        for p in products:
            qty = lines[p["code"]]
            conn.execute("UPDATE products SET units_sold = units_sold + %s WHERE id = %s", (qty, p["id"]))
            conn.execute(
                """INSERT INTO order_items (order_id, product_id, maker_id, quantity, unit_price_inr)
                   VALUES (%s, %s, %s, %s, %s)""",
                (order["id"], p["id"], p["maker_id"], qty, p["price_inr"]),
            )
        audit(conn, None, "order.placed", "order", order["code"],
              {"total_inr": total, "payment_method": body.payment_method, "items": len(products)})
    return order_summary(conn, order["code"])


def _lock_order(conn: psycopg.Connection, code: str) -> dict:
    order = conn.execute("SELECT * FROM orders WHERE code = %s FOR UPDATE", (code.upper(),)).fetchone()
    if order is None:
        raise not_found("Order not found")
    return order


def pay_order(conn: psycopg.Connection, code: str) -> dict:
    """Simulated UPI success callback."""
    order = _lock_order(conn, code)
    if order["payment_status"] == "paid":
        return order_summary(conn, order["code"])  # idempotent: a double-click pays once
    if order["status"] != "awaiting_payment" or order["payment_method"] != "upi":
        raise conflict(f"This order cannot be paid online (status: {order['status']})")
    conn.execute("UPDATE orders SET payment_status = 'paid', status = 'placed', paid_at = now() WHERE id = %s",
                 (order["id"],))
    audit(conn, None, "order.paid", "order", order["code"], {"total_inr": order["total_inr"], "simulated": True})
    return order_summary(conn, order["code"])


def cancel_unpaid_order(conn: psycopg.Connection, code: str) -> dict:
    order = _lock_order(conn, code)
    if order["status"] == "cancelled":
        return order_summary(conn, order["code"])
    if order["status"] != "awaiting_payment":
        raise conflict("Only an unpaid order can be cancelled here")
    items = conn.execute("SELECT product_id, quantity FROM order_items WHERE order_id = %s ORDER BY product_id",
                         (order["id"],)).fetchall()
    for i in items:
        conn.execute("UPDATE products SET units_sold = units_sold - %s WHERE id = %s", (i["quantity"], i["product_id"]))
    conn.execute("UPDATE orders SET status = 'cancelled' WHERE id = %s", (order["id"],))
    audit(conn, None, "order.cancelled", "order", order["code"], {"reason": "payment abandoned"})
    return order_summary(conn, order["code"])


def order_summary(conn: psycopg.Connection, code: str) -> dict:
    """What the buyer's confirmation page shows. No address or phone: anyone holding
    the order code can open this page."""
    order = conn.execute(
        "SELECT code, status, payment_method, payment_status, total_inr, city, created_at, paid_at "
        "FROM orders WHERE code = %s", (code.upper(),)).fetchone()
    if order is None:
        raise not_found("Order not found")
    items = conn.execute(
        """SELECT p.code, p.title, p.photo_path, oi.quantity, oi.unit_price_inr, oi.shipped_at,
                  COALESCE(mp.organisation_name, 'Independent maker') AS maker_name
           FROM order_items oi JOIN orders o ON o.id = oi.order_id JOIN products p ON p.id = oi.product_id
           LEFT JOIN maker_profiles mp ON mp.user_id = oi.maker_id
           WHERE o.code = %s ORDER BY p.title""",
        (order["code"],),
    ).fetchall()
    return {**order, "items": items}


def maker_sales(conn: psycopg.Connection, maker_id) -> list[dict]:
    """The maker ships the order, so they see the delivery address for orders containing their products."""
    return conn.execute(
        """SELECT o.code AS order_code, o.status, o.payment_method, o.payment_status, o.created_at,
                  o.buyer_name, o.buyer_phone, o.address_line, o.city, o.pincode,
                  json_agg(json_build_object('code', p.code, 'title', p.title, 'quantity', oi.quantity,
                           'unit_price_inr', oi.unit_price_inr, 'shipped_at', oi.shipped_at) ORDER BY p.title) AS items,
                  sum(oi.quantity * oi.unit_price_inr)::int AS amount_inr,
                  bool_and(oi.shipped_at IS NOT NULL) AS shipped
           FROM order_items oi JOIN orders o ON o.id = oi.order_id JOIN products p ON p.id = oi.product_id
           WHERE oi.maker_id = %s AND o.status <> 'cancelled'
           GROUP BY o.id ORDER BY o.created_at DESC""",
        (maker_id,),
    ).fetchall()


def ship_items(conn: psycopg.Connection, order_code: str, maker_id, actor_id) -> dict:
    order = _lock_order(conn, order_code)
    if order["status"] not in ("placed", "shipped"):
        raise conflict("Only placed orders can be shipped" if order["status"] != "awaiting_payment"
                       else "Wait for the buyer's payment before shipping")
    updated = conn.execute(
        "UPDATE order_items SET shipped_at = now() WHERE order_id = %s AND maker_id = %s AND shipped_at IS NULL "
        "RETURNING id", (order["id"], maker_id)).fetchall()
    if not updated and not conn.execute("SELECT 1 FROM order_items WHERE order_id = %s AND maker_id = %s",
                                        (order["id"], maker_id)).fetchone():
        raise not_found("This order has none of your products")
    pending = conn.execute("SELECT count(*) AS n FROM order_items WHERE order_id = %s AND shipped_at IS NULL",
                           (order["id"],)).fetchone()["n"]
    status = "shipped" if pending == 0 else order["status"]
    conn.execute("UPDATE orders SET status = %s WHERE id = %s", (status, order["id"]))
    audit(conn, actor_id, "order.shipped", "order", order["code"], {"items": len(updated), "order_status": status})
    return {"order_code": order["code"], "status": status, "shipped_items": len(updated)}


def set_listing(conn: psycopg.Connection, code: str, price_inr: int | None, artisan_note: str | None) -> dict:
    row = conn.execute(
        """UPDATE products SET price_inr = COALESCE(%s, price_inr), artisan_note = COALESCE(%s, artisan_note)
           WHERE code = %s RETURNING code, price_inr, artisan_note""",
        (price_inr, artisan_note, code),
    ).fetchone()
    if row is None:
        raise not_found("Product not found")
    return row
