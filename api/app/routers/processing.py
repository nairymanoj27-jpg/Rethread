"""Processor endpoints: inspection queue and processing records."""
from fastapi import APIRouter, Depends

from ..db import get_conn
from ..schemas import ProcessingCompleteBody, ProcessingCorrectionBody
from ..security import CurrentUser, require_roles
from ..services import processing as svc

router = APIRouter(prefix="/api/processing", tags=["processing"])
processor_only = require_roles("processor")


@router.get("")
def list_processing(status: str | None = None, user: CurrentUser = Depends(processor_only), conn=Depends(get_conn)):
    where = "TRUE" if user.is_admin else "pb.organisation_id = %s"
    params = [] if user.is_admin else [user.organisation_id]
    return conn.execute(
        f"""SELECT pb.code, pb.status, pb.input_g, pb.usable_g, pb.rejected_g, pb.loss_g, pb.verification_level,
                   pb.created_at, pb.completed_at, b.code AS batch_code, r.code AS request_code, r.title AS request_title,
                   (SELECT count(*) FROM processing_inputs pi WHERE pi.processing_batch_id = pb.id)::int AS inputs
            FROM processing_batches pb
            JOIN collection_batches b ON b.id = pb.collection_batch_id
            JOIN material_requests r ON r.id = b.request_id
            WHERE {where} AND (%s::text IS NULL OR pb.status = %s)
            ORDER BY (pb.status = 'completed'), pb.created_at DESC""",
        (*params, status, status),
    ).fetchall()


@router.get("/{code}")
def get_processing(code: str, user: CurrentUser = Depends(processor_only), conn=Depends(get_conn)):
    pb = svc.load_processing(conn, code)
    svc.require_processor(user, pb)
    return svc.processing_detail(conn, pb)


@router.post("/{code}/start")
def start(code: str, user: CurrentUser = Depends(processor_only), conn=Depends(get_conn)):
    return svc.start_processing(conn, code, user)


@router.post("/{code}/complete")
def complete(code: str, body: ProcessingCompleteBody, user: CurrentUser = Depends(processor_only),
             conn=Depends(get_conn)):
    return svc.complete_processing(conn, code, user, body.inputs, body.notes)


@router.post("/{code}/corrections")
def correct(code: str, body: ProcessingCorrectionBody, user: CurrentUser = Depends(processor_only),
            conn=Depends(get_conn)):
    return svc.correct_processing(conn, code, user, body)
