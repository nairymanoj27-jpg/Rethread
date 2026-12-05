"""Small helpers so services can raise HTTP-meaningful errors with clear messages."""
from fastapi import HTTPException


def bad_request(message: str) -> HTTPException:
    return HTTPException(status_code=400, detail=message)


def forbidden(message: str = "You do not have permission to perform this action") -> HTTPException:
    return HTTPException(status_code=403, detail=message)


def not_found(message: str = "Not found") -> HTTPException:
    return HTTPException(status_code=404, detail=message)


def conflict(message: str) -> HTTPException:
    return HTTPException(status_code=409, detail=message)
