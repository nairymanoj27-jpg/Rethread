"""Writers for the two append-only ledgers: audit_log and inventory_events."""
from typing import Any
from uuid import UUID

import psycopg
from psycopg.types.json import Jsonb

from ..vocab import VERIFICATION_RANK


def audit(conn: psycopg.Connection, actor_id: UUID | None, action: str, entity_type: str,
          entity_code: str | None = None, details: dict[str, Any] | None = None) -> None:
    conn.execute(
        "INSERT INTO audit_log (actor_id, action, entity_type, entity_code, details) VALUES (%s, %s, %s, %s, %s)",
        (actor_id, action, entity_type, entity_code, Jsonb(details or {})),
    )


def inventory_event(conn: psycopg.Connection, lot_id: UUID, event_type: str, *,
                    quantity_g: int | None = None, allocated_delta_g: int = 0,
                    allocation_id: UUID | None = None, actor_id: UUID | None = None,
                    reason: str | None = None, metadata: dict[str, Any] | None = None) -> None:
    conn.execute(
        """INSERT INTO inventory_events
             (lot_id, event_type, quantity_g, allocated_delta_g, allocation_id, actor_id, reason, metadata)
           VALUES (%s, %s, %s, %s, %s, %s, %s, %s)""",
        (lot_id, event_type, quantity_g, allocated_delta_g, allocation_id, actor_id, reason, Jsonb(metadata or {})),
    )


def upgrade_verification(conn: psycopg.Connection, lot_id: UUID, level: str, actor_id: UUID | None,
                         reason: str) -> bool:
    """Raise a lot's verification level. Never downgrades. Returns True if changed."""
    row = conn.execute("SELECT verification FROM material_lots WHERE id = %s FOR UPDATE", (lot_id,)).fetchone()
    if row is None or VERIFICATION_RANK[level] <= VERIFICATION_RANK[row["verification"]]:
        return False
    conn.execute("UPDATE material_lots SET verification = %s WHERE id = %s", (level, lot_id))
    inventory_event(conn, lot_id, "verification_upgraded", actor_id=actor_id, reason=reason,
                    metadata={"from": row["verification"], "to": level})
    return True
