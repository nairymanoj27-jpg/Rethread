"""Endpoints about the signed-in user."""
from fastapi import APIRouter, Depends

from ..db import get_conn
from ..security import CurrentUser, get_current_user

router = APIRouter(prefix="/api/me", tags=["me"])


@router.get("/activity")
def my_activity(user: CurrentUser = Depends(get_current_user), conn=Depends(get_conn)):
    return conn.execute(
        "SELECT action, entity_type, entity_code, details, created_at FROM audit_log "
        "WHERE actor_id = %s ORDER BY id DESC LIMIT 100",
        (user.id,),
    ).fetchall()
