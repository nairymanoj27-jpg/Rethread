"""Explainable, rule-based matching engine (no machine learning).

Step 1 - Eligibility: hard rules remove lots that can never satisfy the request
         (wrong fabric, rejected colour, unacceptable condition, unavailable...).
Step 2 - Scoring: each remaining lot gets a 0-100 score from five weighted
         signals. The weights are illustrative starting values chosen by the
         team, NOT scientifically validated. Every score carries a plain-English
         explanation built from the same signals.
Step 3 - Planning: lots are taken greedily in score order until the request's
         remaining quantity is covered (see allocation.py for the reservation).

Fabric types are supplier-declared until a collector or processor inspects them.
"""
from dataclasses import dataclass, field
from datetime import date

import psycopg

from ..vocab import label

# Weights add up to 100. Change them here; nothing else needs to change.
WEIGHTS = {"fabric": 35, "colour": 20, "format": 20, "condition": 15, "quantity": 10}

FABRIC_EXACT = 1.0
FABRIC_SUBSTITUTE = 0.6
COLOUR_PREFERRED = 1.0
COLOUR_NO_PREFERENCE = 0.7
COLOUR_OTHER = 0.3
FORMAT_NO_PREFERENCE = 0.8
CONDITION_QUALITY = {"clean_dry": 1.0, "dusty": 0.8, "unknown": 0.5, "stained": 0.5, "damaged": 0.4, "wet": 0.3}
# Rough size ordering used to give partial credit when the format differs from the preference.
FORMAT_SIZE = {"large_patch": 5, "medium_patch": 4, "small_patch": 3, "strip": 3, "mixed_pieces": 3,
               "narrow_strip": 2, "trim": 1, "other": 3}  # "other" (typed by the seller) is treated as mid-size

NEVER_ELIGIBLE_CONDITIONS = {"contaminated"}
ELIGIBLE_STATUSES = {"available", "partially_reserved"}


@dataclass
class LotEvaluation:
    lot: dict
    eligible: bool
    exclusion_reason: str | None = None
    score: int = 0
    signals: dict[str, float] = field(default_factory=dict)
    reasons: list[str] = field(default_factory=list)
    explanation: str = ""


def _exclude(lot: dict, reason: str) -> LotEvaluation:
    return LotEvaluation(lot=lot, eligible=False, exclusion_reason=reason, explanation=f"Excluded: {reason}.")


def evaluate_lot(req: dict, lot: dict, today: date | None = None) -> LotEvaluation:
    today = today or date.today()

    # ---- Step 1: eligibility -------------------------------------------------
    if lot["status"] not in ELIGIBLE_STATUSES:
        return _exclude(lot, f"lot is {label(lot['status'])}")
    if lot["available_g"] <= 0:
        return _exclude(lot, "lot is fully reserved")
    if lot.get("available_until") and lot["available_until"] < today:
        return _exclude(lot, "pickup window has expired")
    if lot.get("seller_id") is not None and lot.get("seller_id") == req.get("maker_id"):
        return _exclude(lot, "lot belongs to the requesting maker")

    condition = lot["condition"]
    if condition in NEVER_ELIGIBLE_CONDITIONS:
        return _exclude(lot, "contaminated material is never matched")
    if condition not in req["acceptable_conditions"]:
        return _exclude(lot, f"condition '{label(condition)}' is not accepted")

    fabric = lot["fabric_family"]
    if fabric == req["preferred_fabric"]:
        fabric_signal, fabric_reason = FABRIC_EXACT, f"exact {label(fabric)} match"
    elif fabric in req["substitute_fabrics"]:
        fabric_signal = FABRIC_SUBSTITUTE
        fabric_reason = f"accepted substitute ({label(fabric)} for {label(req['preferred_fabric'])})"
    else:
        return _exclude(lot, f"{label(fabric)} is not compatible with {label(req['preferred_fabric'])}")

    colour = lot["colour"]
    if colour in req["rejected_colours"]:
        return _exclude(lot, f"colour {label(colour)} is rejected")

    need_dim = req.get("min_dimension_cm")
    if need_dim and lot.get("min_dimension_cm") is not None and lot["min_dimension_cm"] < need_dim:
        return _exclude(lot, f"pieces are {lot['min_dimension_cm']} cm, below the {need_dim} cm minimum")

    # ---- Step 2: scoring -----------------------------------------------------
    signals: dict[str, float] = {"fabric": fabric_signal}
    reasons = [fabric_reason]

    if not req["preferred_colours"]:
        signals["colour"] = COLOUR_NO_PREFERENCE
        reasons.append(f"{label(colour)} (no colour preference)")
    elif colour in req["preferred_colours"]:
        signals["colour"] = COLOUR_PREFERRED
        reasons.append(f"accepted colour ({label(colour)})")
    else:
        signals["colour"] = COLOUR_OTHER
        reasons.append(f"colour {label(colour)} is not in the preferred list")

    fmt = lot["format"]
    if not req["preferred_formats"]:
        signals["format"] = FORMAT_NO_PREFERENCE
        reasons.append(f"{label(fmt)} (no format preference)")
    elif fmt in req["preferred_formats"]:
        signals["format"] = 1.0
        reasons.append(f"suitable format ({label(fmt)})")
    else:
        gap = min(abs(FORMAT_SIZE[fmt] - FORMAT_SIZE[p]) for p in req["preferred_formats"])
        signals["format"] = max(0.2, 1.0 - 0.25 * gap)
        reasons.append(f"different format ({label(fmt)})")

    signals["condition"] = CONDITION_QUALITY.get(condition, 0.5)
    reasons.append(f"{label(condition)} condition" if condition == "clean_dry"
                   else f"{label(condition)} condition (accepted)")

    contribution = min(lot["available_g"], req["required_g"])
    signals["quantity"] = contribution / req["required_g"]
    reasons.append(f"can supply {contribution:,} g ({round(100 * signals['quantity'])}% of request)")

    score = round(sum(WEIGHTS[k] * signals[k] for k in WEIGHTS))
    if score >= 80:
        headline = "High compatibility"
    elif score >= 60:
        headline = "Good compatibility"
    else:
        headline = "Moderate compatibility"

    return LotEvaluation(
        lot=lot, eligible=True, score=score,
        signals={k: round(v, 3) for k, v in signals.items()},
        reasons=reasons,
        explanation=f"{headline}: " + ", ".join(reasons) + ".",
    )


def rank_lots(req: dict, lots: list[dict], today: date | None = None) -> tuple[list[LotEvaluation], list[LotEvaluation]]:
    """Returns (eligible lots best-first, excluded lots)."""
    evaluations = [evaluate_lot(req, lot, today) for lot in lots]
    eligible = [e for e in evaluations if e.eligible]
    excluded = [e for e in evaluations if not e.eligible]
    # Deterministic order: score, then larger lots (fewer stops), then oldest listing, then code.
    eligible.sort(key=lambda e: (-e.score, -e.lot["available_g"], e.lot["created_at"], e.lot["code"]))
    return eligible, excluded


def plan_allocation(ranked: list[LotEvaluation], remaining_g: int) -> list[tuple[LotEvaluation, int]]:
    """Greedy multi-source plan: take from best lots first until the need is covered."""
    plan: list[tuple[LotEvaluation, int]] = []
    for ev in ranked:
        if remaining_g <= 0:
            break
        take = min(ev.lot["available_g"], remaining_g)
        if take > 0:
            plan.append((ev, take))
            remaining_g -= take
    return plan


CANDIDATE_SQL = """
SELECT l.id, l.code, l.seller_id, l.fabric_family, l.colour, l.format, l.condition,
       l.estimated_g, l.allocated_g, l.available_g, l.min_dimension_cm, l.status,
       l.available_until, l.locality, l.verification, l.photo_paths, l.is_demo, l.created_at,
       sp.category AS seller_category
FROM material_lots l
JOIN users u ON u.id = l.seller_id AND u.status = 'active'
JOIN seller_profiles sp ON sp.user_id = l.seller_id
WHERE l.status IN ('available', 'partially_reserved') AND l.available_g > 0
"""


def fetch_candidate_lots(conn: psycopg.Connection, req: dict, *, lock: bool = False,
                         exclude_lot_ids: set | None = None) -> list[dict]:
    """With lock=True the candidate rows are locked (SELECT ... FOR UPDATE) in id
    order, so concurrent allocations queue up instead of double-reserving and
    cannot deadlock each other."""
    if lock:
        fabrics = [req["preferred_fabric"], *req["substitute_fabrics"]]
        rows = conn.execute(
            CANDIDATE_SQL + " AND l.fabric_family = ANY(%s) ORDER BY l.id FOR UPDATE OF l",
            (fabrics,),
        ).fetchall()
    else:
        rows = conn.execute(CANDIDATE_SQL + " ORDER BY l.created_at").fetchall()
    if exclude_lot_ids:
        rows = [r for r in rows if r["id"] not in exclude_lot_ids]
    return rows


def public_match(ev: LotEvaluation, planned_g: int | None = None) -> dict:
    """Fields a maker may see. No address, coordinates, phone or user IDs."""
    lot = ev.lot
    return {
        "lot_code": lot["code"],
        "fabric_family": lot["fabric_family"],
        "colour": lot["colour"],
        "format": lot["format"],
        "condition": lot["condition"],
        "available_g": lot["available_g"],
        "locality": lot["locality"],
        "seller_category": lot["seller_category"],
        "verification": lot["verification"],
        "photo_paths": lot["photo_paths"],
        "is_demo": lot["is_demo"],
        "score": ev.score,
        "signals": ev.signals,
        "explanation": ev.explanation,
        "planned_g": planned_g,
    }


def preview_matches(conn: psycopg.Connection, req: dict) -> dict:
    """Read-only matching result for a request (nothing is reserved)."""
    active = conn.execute(
        "SELECT lot_id FROM allocations WHERE request_id = %s AND status IN ('reserved','in_collection','collected')",
        (req["id"],),
    ).fetchall()
    lots = fetch_candidate_lots(conn, req, exclude_lot_ids={r["lot_id"] for r in active})
    eligible, excluded = rank_lots(req, lots)
    remaining = max(0, req["required_g"] - req["allocated_g"])
    plan = {ev.lot["code"]: take for ev, take in plan_allocation(eligible, remaining)}
    summary: dict[str, int] = {}
    for ev in excluded:
        summary[ev.exclusion_reason] = summary.get(ev.exclusion_reason, 0) + 1
    planned_total = sum(plan.values())
    return {
        "request_code": req["code"],
        "required_g": req["required_g"],
        "already_allocated_g": req["allocated_g"],
        "remaining_g": remaining,
        "plannable_g": planned_total,
        "shortfall_g": max(0, remaining - planned_total),
        "weights": WEIGHTS,
        "matches": [public_match(ev, plan.get(ev.lot["code"])) for ev in eligible],
        "excluded_count": len(excluded),
        "excluded_summary": [{"reason": k, "count": v} for k, v in sorted(summary.items(), key=lambda x: -x[1])],
        "method": "Rule-based weighted scoring (weights are illustrative, not scientifically validated). "
                  "Fabric types are supplier-declared until inspected.",
    }
