"""PostgreSQL connection pool (psycopg 3, raw SQL, dict rows).

Each HTTP request gets one pooled connection = one transaction. The pool
commits when the request handler finishes without error and rolls back if an
exception escapes, so a failed request never leaves partial writes behind.
"""
from collections.abc import Iterator

import psycopg
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from .config import settings

pool: ConnectionPool | None = None


def open_pool(conninfo: str | None = None) -> ConnectionPool:
    global pool
    if pool is None:
        pool = ConnectionPool(
            conninfo or settings.database_url,
            min_size=1,
            max_size=10,
            kwargs={"row_factory": dict_row},
            open=True,
        )
        pool.wait(timeout=30)
    return pool


def close_pool() -> None:
    global pool
    if pool is not None:
        pool.close()
        pool = None


def get_conn() -> Iterator[psycopg.Connection]:
    """FastAPI dependency: yields a connection inside a transaction."""
    assert pool is not None, "database pool not initialised"
    with pool.connection() as conn:
        yield conn
