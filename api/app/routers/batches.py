"""NGO / collection partner, collector and hub receiving endpoints."""
import psycopg
from fastapi import APIRouter, Depends, File, UploadFile
from pydantic import BaseModel

from ..db import get_conn
from ..errors import forbidden
from ..schemas import CollectBody, ReceiveBody, SkipBody
from ..security import CurrentUser, get_current_user, require_roles
from ..services import collection as svc
from ..services.audit import audit
from ..services.uploads import save_image

router = APIRouter(prefix="/api", tags=["collection"])
ops_only = require_roles("ngo", "collector", "processor")
collector_only = require_roles("collector")


def _scope_sql(user: CurrentUser) -> tuple[str, list]:
    if user.is_admin:
        return "TRUE", []
    clauses, params = [], []
    if user.can_operate("collector"):
        clauses.append("b.collector_id = %s")
        params.append(user.id)
    if user.can_operate("ngo") or user.can_operate("processor"):
        clauses.append("b.organisation_id = %s")
        params.append(user.organisation_id)
    return ("(" + " OR ".join(clauses) + ")") if clauses else "FALSE", params


BATCH_LIST_SQL = """
SELECT b.code, b.status, b.planned_g, b.created_at, b.assigned_at, b.route_distance_m, b.assignment_note,
       r.code AS request_code, r.title AS request_title, h.name AS hub_name, h.is_demo AS hub_is_demo,
       u.display_name AS collector_name, c.is_demo AS collector_is_demo,
       (SELECT count(*) FROM collection_stops s WHERE s.batch_id = b.id)::int AS stops,
       (SELECT count(*) FROM collection_stops s WHERE s.batch_id = b.id AND s.status IN ('collected','skipped'))::int AS stops_done,
       (SELECT sum(actual_g) FROM collection_stops s WHERE s.batch_id = b.id)::int AS collected_g,
       (SELECT sum(received_g) FROM collection_stops s WHERE s.batch_id = b.id)::int AS received_g
FROM collection_batches b
JOIN material_requests r ON r.id = b.request_id
JOIN hubs h ON h.id = b.hub_id
LEFT JOIN users u ON u.id = b.collector_id
LEFT JOIN collectors c ON c.user_id = b.collector_id
"""


@router.get("/batches")
def list_batches(status: str | None = None, user: CurrentUser = Depends(ops_only), conn=Depends(get_conn)):
    where, params = _scope_sql(user)
    sql = BATCH_LIST_SQL + f" WHERE {where} AND (%s::text IS NULL OR b.status = %s) ORDER BY b.created_at DESC"
    return conn.execute(sql, (*params, status, status)).fetchall()


@router.get("/batches/{code}")
def get_batch(code: str, user: CurrentUser = Depends(get_current_user), conn=Depends(get_conn)):
    batch = svc.load_batch(conn, code)
    return svc.batch_detail(conn, batch, user)


@router.post("/batches/{code}/stops/{stop_id}/arrive")
def arrive(code: str, stop_id: str, user: CurrentUser = Depends(collector_only), conn=Depends(get_conn)):
    return svc.arrive_stop(conn, code, stop_id, user)


@router.post("/batches/{code}/stops/{stop_id}/collect")
def collect(code: str, stop_id: str, body: CollectBody, user: CurrentUser = Depends(collector_only),
            conn=Depends(get_conn)):
    return svc.collect_stop(conn, code, stop_id, user, body.actual_g, body.observed_condition, body.discrepancy_reason)


@router.post("/batches/{code}/stops/{stop_id}/skip")
def skip(code: str, stop_id: str, body: SkipBody, user: CurrentUser = Depends(collector_only),
         conn=Depends(get_conn)):
    return svc.skip_stop(conn, code, stop_id, user, body.reason)


@router.post("/batches/{code}/stops/{stop_id}/evidence")
def evidence(code: str, stop_id: str, file: UploadFile = File(...), user: CurrentUser = Depends(collector_only),
             conn=Depends(get_conn)):
    batch = svc.load_batch(conn, code)
    svc.require_assigned_collector(user, batch)  # check permission before touching the disk
    return svc.set_evidence_photo(conn, code, stop_id, user, save_image(file))


@router.post("/batches/{code}/stops/{stop_id}/receive")
def receive(code: str, stop_id: str, body: ReceiveBody, user: CurrentUser = Depends(ops_only),
            conn=Depends(get_conn)):
    return svc.receive_stop(conn, code, stop_id, user, body.received_g, body.received_condition,
                            body.discrepancy_reason, body.inspection_notes)


@router.post("/batches/{code}/finalize-receiving")
def finalize(code: str, user: CurrentUser = Depends(ops_only), conn=Depends(get_conn)):
    return svc.finalize_receiving(conn, code, user)


@router.get("/hub/receiving")
def receiving_queue(user: CurrentUser = Depends(ops_only), conn=Depends(get_conn)):
    if not (user.is_admin or user.can_operate("ngo") or user.can_operate("processor")):
        raise forbidden("Hub receiving is limited to hub staff")
    where = "TRUE" if user.is_admin else "b.organisation_id = %s"
    params = [] if user.is_admin else [user.organisation_id]
    return conn.execute(BATCH_LIST_SQL + f" WHERE {where} AND b.status IN ('in_progress','collected') "
                        "ORDER BY b.created_at", params).fetchall()


@router.get("/ngo/summary")
def ngo_summary(user: CurrentUser = Depends(ops_only), conn=Depends(get_conn)):
    where, params = _scope_sql(user)
    stats = conn.execute(
        f"""SELECT
              count(*) FILTER (WHERE b.status IN ('assigned','in_progress'))::int AS active_batches,
              count(*) FILTER (WHERE b.status = 'proposed')::int AS unassigned_batches,
              count(*) FILTER (WHERE b.status IN ('received','completed'))::int AS completed_batches
            FROM collection_batches b WHERE {where}""",
        params,
    ).fetchone()
    stops = conn.execute(
        f"""SELECT count(*) FILTER (WHERE s.status IN ('pending','arrived') AND b.status IN ('assigned','in_progress'))::int AS pending_pickups,
                   count(*) FILTER (WHERE s.status = 'collected')::int AS completed_pickups,
                   COALESCE(sum(s.actual_g), 0)::int AS collected_g,
                   COALESCE(sum(s.received_g), 0)::int AS received_g
            FROM collection_stops s JOIN collection_batches b ON b.id = s.batch_id WHERE {where}""",
        params,
    ).fetchone()
    queue_where = "TRUE" if user.is_admin else "pb.organisation_id = %s"
    queue = conn.execute(
        f"SELECT count(*)::int AS n FROM processing_batches pb WHERE {queue_where} AND pb.status <> 'completed'",
        [] if user.is_admin else [user.organisation_id],
    ).fetchone()["n"]
    org = None
    if user.organisation_id:
        org = conn.execute("SELECT name, approval_status, operating_area, is_demo FROM organisations WHERE id = %s",
                           (user.organisation_id,)).fetchone()
    return {**stats, **stops, "processing_queue": queue, "organisation": org}


@router.get("/ngo/organisation")
def my_organisation(user: CurrentUser = Depends(get_current_user), conn=Depends(get_conn)):
    """Visible to members even while pending, so they can see their approval status."""
    if not user.organisation_id:
        raise forbidden("Your account is not part of an organisation")
    org = conn.execute("SELECT * FROM organisations WHERE id = %s", (user.organisation_id,)).fetchone()
    hubs = conn.execute("SELECT name, address_line, locality, lat, lng, is_demo FROM hubs WHERE organisation_id = %s",
                        (user.organisation_id,)).fetchall()
    members = conn.execute(
        """SELECT u.display_name, u.username, u.status, array_agg(r.role ORDER BY r.role) AS roles,
                  c.capacity_g, c.max_stops, c.is_available, c.is_demo AS collector_is_demo
           FROM users u JOIN user_roles r ON r.user_id = u.id LEFT JOIN collectors c ON c.user_id = u.id
           WHERE u.organisation_id = %s GROUP BY u.id, c.user_id ORDER BY u.display_name""",
        (user.organisation_id,),
    ).fetchall()
    return {"organisation": {k: v for k, v in org.items() if k not in ("reviewed_by",)}, "hubs": hubs,
            "members": members}


class AvailabilityBody(BaseModel):
    is_available: bool


@router.post("/collector/availability")
def set_availability(body: AvailabilityBody, user: CurrentUser = Depends(collector_only), conn=Depends(get_conn)):
    row = conn.execute("UPDATE collectors SET is_available = %s WHERE user_id = %s RETURNING is_available",
                       (body.is_available, user.id)).fetchone()
    if row is None:
        raise forbidden("No collector profile for this account")
    audit(conn, user.id, "collector.availability", "user", user.username, {"is_available": body.is_available})
    return row
