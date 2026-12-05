"""Rethread API entry point."""
import logging
import os
from contextlib import asynccontextmanager

import psycopg
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from . import db
from .config import settings
from .routers import admin, auth, batches, lots, passport, processing, products, requests, shop, users

log = logging.getLogger("rethread")


@asynccontextmanager
async def lifespan(app: FastAPI):
    pool = db.open_pool()
    os.makedirs(settings.upload_dir, exist_ok=True)
    if settings.demo_mode:
        with pool.connection() as conn:
            empty = conn.execute("SELECT count(*) AS n FROM users").fetchone()["n"] == 0
            if empty:
                from .seed import reset_and_seed
                log.warning("Empty database and DEMO_MODE=true: seeding demonstration data")
                reset_and_seed(conn)
    yield
    db.close_pool()


app = FastAPI(title="Rethread API", version="1.0.0", lifespan=lifespan,
              description="Demand-driven circular textile recovery network (hackathon prototype).")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.exception_handler(psycopg.errors.IntegrityError)
async def integrity_error(request: Request, exc: psycopg.errors.IntegrityError):
    # Database constraints are the last line of defence (e.g. stock bounds, mass balance).
    constraint = getattr(exc.diag, "constraint_name", None)
    return JSONResponse(status_code=409, content={
        "detail": "The database rejected this change because it would break a data rule"
                  + (f" ({constraint})" if constraint else "") + "."})


@app.exception_handler(psycopg.errors.DeadlockDetected)
async def deadlock(request: Request, exc):
    return JSONResponse(status_code=409, content={"detail": "Another operation touched the same stock; please retry."})


@app.get("/api/health")
def health():
    with db.pool.connection() as conn:
        conn.execute("SELECT 1")
    return {"status": "ok", "demo_mode": settings.demo_mode}


for r in (auth.router, users.router, lots.router, requests.router, batches.router, processing.router,
          products.router, passport.router, shop.router, admin.router):
    app.include_router(r)
