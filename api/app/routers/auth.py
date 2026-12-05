"""Registration, login and the current-user endpoint."""
from typing import Annotated, Union

import psycopg
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from ..config import settings
from ..db import get_conn
from ..errors import conflict
from ..schemas import LoginBody, MakerRegistration, NgoRegistration, SellerRegistration
from ..security import CurrentUser, create_token, get_current_user, hash_password, load_user, verify_password
from ..services.audit import audit

router = APIRouter(prefix="/api/auth", tags=["auth"])

_DUMMY_HASH = hash_password("timing-equaliser-not-a-real-password")
# Bump when the wording of the privacy notice (web/src/pages/Privacy.tsx) changes.
PRIVACY_NOTICE_VERSION = "2026-12-05"

Registration = Annotated[Union[SellerRegistration, MakerRegistration, NgoRegistration],
                         Field(discriminator="account_type")]


def profile_for(conn: psycopg.Connection, user: CurrentUser) -> dict:
    profile: dict = {}
    if user.has("seller"):
        profile["seller"] = conn.execute(
            "SELECT category, locality, address_line, lat, lng, availability FROM seller_profiles WHERE user_id = %s",
            (user.id,)).fetchone()
    if user.has("maker"):
        profile["maker"] = conn.execute(
            "SELECT maker_type, organisation_name, locality, product_interests, preferred_fabrics "
            "FROM maker_profiles WHERE user_id = %s", (user.id,)).fetchone()
    if user.has("collector"):
        profile["collector"] = conn.execute(
            "SELECT capacity_g, max_stops, max_active_batches, is_available, vehicle, is_demo "
            "FROM collectors WHERE user_id = %s", (user.id,)).fetchone()
    return profile


@router.post("/login")
def login(body: LoginBody, conn: psycopg.Connection = Depends(get_conn)):
    row = conn.execute("SELECT id, password_hash, status FROM users WHERE username = %s",
                       (body.username,)).fetchone()
    # Same message and same bcrypt cost for unknown user and wrong password, so neither
    # the response nor its timing reveals which usernames exist.
    password_ok = verify_password(body.password, row["password_hash"] if row else _DUMMY_HASH)
    if row is None or not password_ok:
        raise HTTPException(status_code=401, detail="Incorrect username or password")
    if row["status"] != "active":
        raise HTTPException(status_code=403, detail="This account is suspended")
    user = load_user(conn, row["id"])
    return {"access_token": create_token(user.id), "token_type": "bearer",
            "expires_in_hours": settings.jwt_ttl_hours, "user": user.public_dict()}


@router.post("/register", status_code=201)
def register(body: Registration, conn: psycopg.Connection = Depends(get_conn)):
    if conn.execute("SELECT 1 FROM users WHERE username = %s", (body.username,)).fetchone():
        raise conflict("That username is already taken")
    pw = hash_password(body.password)

    org_id = None
    if isinstance(body, NgoRegistration):
        org_id = conn.execute(
            """INSERT INTO organisations (name, category, contact_person, phone, email, operating_area,
                   collection_capacity_kg, collectors_count, hub_details)
               VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s) RETURNING id""",
            (body.organisation_name, body.category, body.contact_person, body.phone, body.email,
             body.operating_area, body.collection_capacity_kg, body.collectors_count, body.hub_details),
        ).fetchone()["id"]
        display_name = body.contact_person
    else:
        display_name = body.name

    user_id = conn.execute(
        """INSERT INTO users (username, password_hash, display_name, phone, email, organisation_id,
                              consent_at, consent_version)
           VALUES (%s, %s, %s, %s, %s, %s, now(), %s) RETURNING id""",
        (body.username, pw, display_name, body.phone, body.email, org_id, PRIVACY_NOTICE_VERSION),
    ).fetchone()["id"]
    # Role comes only from the validated account_type literal; 'admin' is impossible here.
    conn.execute("INSERT INTO user_roles (user_id, role) VALUES (%s, %s)", (user_id, body.account_type))

    if isinstance(body, SellerRegistration):
        conn.execute(
            """INSERT INTO seller_profiles (user_id, category, locality, address_line, lat, lng, availability)
               VALUES (%s, %s, %s, %s, %s, %s, %s)""",
            (user_id, body.category, body.locality, body.address_line, body.lat, body.lng, body.availability),
        )
    elif isinstance(body, MakerRegistration):
        conn.execute(
            """INSERT INTO maker_profiles (user_id, maker_type, organisation_name, locality,
                   product_interests, preferred_fabrics) VALUES (%s, %s, %s, %s, %s, %s)""",
            (user_id, body.maker_type, body.organisation_name, body.locality, body.product_interests,
             list(body.preferred_fabrics)),
        )
    audit(conn, user_id, "user.registered", "user", body.username, {"account_type": body.account_type})
    user = load_user(conn, user_id)
    return {"access_token": create_token(user.id), "token_type": "bearer",
            "expires_in_hours": settings.jwt_ttl_hours, "user": user.public_dict()}


@router.get("/me")
def me(user: CurrentUser = Depends(get_current_user), conn: psycopg.Connection = Depends(get_conn)):
    return {"user": user.public_dict(), "profile": profile_for(conn, user)}


@router.get("/demo-accounts")
def demo_accounts(conn: psycopg.Connection = Depends(get_conn)):
    """Lists the seeded demo accounts (DEMO_MODE only). No passwords are returned."""
    if not settings.demo_mode:
        return {"enabled": False, "accounts": []}
    rows = conn.execute(
        """SELECT u.username, u.display_name, array_agg(r.role ORDER BY r.role) AS roles,
                  o.name AS organisation_name, sp.category AS seller_category, mp.maker_type
           FROM users u JOIN user_roles r ON r.user_id = u.id
           LEFT JOIN organisations o ON o.id = u.organisation_id
           LEFT JOIN seller_profiles sp ON sp.user_id = u.id
           LEFT JOIN maker_profiles mp ON mp.user_id = u.id
           WHERE u.is_demo AND u.status = 'active'
           GROUP BY u.id, o.name, sp.category, mp.maker_type ORDER BY u.created_at, u.username"""
    ).fetchall()
    return {"enabled": True, "accounts": rows,
            "notice": "Demonstration accounts. All people, organisations and locations are fictional."}


class DemoLoginBody(BaseModel):
    username: str


@router.post("/demo-login")
def demo_login(body: DemoLoginBody, conn: psycopg.Connection = Depends(get_conn)):
    """One-click sign-in for seeded demo accounts. Disabled unless DEMO_MODE=true, and
    only works for accounts flagged is_demo, so real accounts always need a password."""
    if not settings.demo_mode:
        raise HTTPException(status_code=404, detail="Demo login is disabled")
    row = conn.execute("SELECT id FROM users WHERE username = %s AND is_demo AND status = 'active'",
                       (body.username.strip().lower(),)).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Unknown demo account")
    user = load_user(conn, row["id"])
    return {"access_token": create_token(user.id), "token_type": "bearer",
            "expires_in_hours": settings.jwt_ttl_hours, "user": user.public_dict()}
