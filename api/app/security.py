"""Authentication (bcrypt + JWT HS256) and role-based access dependencies.

Roles are re-read from the database on every request, so suspensions and role
changes take effect immediately even if an older token is still valid.
"""
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from uuid import UUID

import bcrypt
import jwt
import psycopg
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from .config import settings
from .db import get_conn

ALL_ROLES = {"seller", "maker", "ngo", "collector", "processor", "admin"}
# Roles that belong to an organisation and need that organisation approved.
OPS_ROLES = {"ngo", "collector", "processor"}
PUBLIC_REGISTRATION_ROLES = {"seller", "maker", "ngo"}

_bearer = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt(rounds=12)).decode("ascii")


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("ascii"))
    except ValueError:
        return False


def create_token(user_id: UUID, expires_in: timedelta | None = None) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "iat": int(now.timestamp()),
        "exp": int((now + (expires_in or timedelta(hours=settings.jwt_ttl_hours))).timestamp()),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_token(token: str) -> UUID:
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
        return UUID(payload["sub"])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Session expired, please log in again")
    except (jwt.InvalidTokenError, KeyError, ValueError):
        raise HTTPException(status_code=401, detail="Invalid authentication token")


@dataclass(frozen=True)
class CurrentUser:
    id: UUID
    username: str
    display_name: str
    status: str
    roles: frozenset[str]
    organisation_id: UUID | None
    organisation_name: str | None
    organisation_status: str | None
    is_demo: bool

    @property
    def is_admin(self) -> bool:
        return "admin" in self.roles

    def has(self, role: str) -> bool:
        return role in self.roles

    def can_operate(self, role: str) -> bool:
        """True if the user holds `role` and, for organisation roles, the organisation is approved."""
        if self.is_admin:
            return True
        if role not in self.roles:
            return False
        if role in OPS_ROLES:
            return self.organisation_status == "approved"
        return True

    def public_dict(self) -> dict:
        return {
            "id": str(self.id),
            "username": self.username,
            "display_name": self.display_name,
            "status": self.status,
            "roles": sorted(self.roles),
            "organisation_id": str(self.organisation_id) if self.organisation_id else None,
            "organisation_name": self.organisation_name,
            "organisation_status": self.organisation_status,
            "is_demo": self.is_demo,
        }


def load_user(conn: psycopg.Connection, user_id: UUID) -> CurrentUser | None:
    row = conn.execute(
        """
        SELECT u.id, u.username, u.display_name, u.status, u.organisation_id, u.is_demo,
               o.name AS organisation_name, o.approval_status AS organisation_status,
               COALESCE(array_agg(r.role) FILTER (WHERE r.role IS NOT NULL), '{}') AS roles
        FROM users u
        LEFT JOIN organisations o ON o.id = u.organisation_id
        LEFT JOIN user_roles r ON r.user_id = u.id
        WHERE u.id = %s
        GROUP BY u.id, o.id
        """,
        (user_id,),
    ).fetchone()
    if row is None:
        return None
    return CurrentUser(
        id=row["id"],
        username=row["username"],
        display_name=row["display_name"],
        status=row["status"],
        roles=frozenset(row["roles"]),
        organisation_id=row["organisation_id"],
        organisation_name=row["organisation_name"],
        organisation_status=row["organisation_status"],
        is_demo=row["is_demo"],
    )


def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer),
    conn: psycopg.Connection = Depends(get_conn),
) -> CurrentUser:
    if creds is None or creds.scheme.lower() != "bearer":
        raise HTTPException(status_code=401, detail="Authentication required")
    user = load_user(conn, decode_token(creds.credentials))
    if user is None:
        raise HTTPException(status_code=401, detail="Account no longer exists")
    if user.status != "active":
        raise HTTPException(status_code=403, detail="This account is suspended")
    return user


def require_roles(*roles: str):
    """Dependency factory. Admin passes every check. Organisation roles need approval."""
    wanted = set(roles)

    def checker(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if user.is_admin:
            return user
        held = wanted & user.roles
        if not held:
            raise HTTPException(status_code=403, detail="Your account does not have access to this area")
        if all(r in OPS_ROLES for r in held) and user.organisation_status != "approved":
            raise HTTPException(
                status_code=403,
                detail="Your organisation is not approved yet. An admin must approve it before operational access is granted.",
            )
        return user

    return checker


require_admin = require_roles("admin")
