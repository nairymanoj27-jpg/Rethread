from datetime import date, datetime, timedelta

from conftest import lot_code_of, new_cotton_request

from app.services.matching import evaluate_lot, plan_allocation, rank_lots

REQ = {
    "id": None, "maker_id": None, "code": "REQ-26-TEST1", "preferred_fabric": "cotton", "substitute_fabrics": ["linen"],
    "preferred_colours": ["blue", "red"], "rejected_colours": ["black"], "preferred_formats": ["medium_patch"],
    "acceptable_conditions": ["clean_dry", "dusty"], "required_g": 5000, "allocated_g": 0, "min_dimension_cm": None,
}


def lot(**kw):
    base = {"code": "LOT-26-AAAAA", "seller_id": "s1", "fabric_family": "cotton", "colour": "blue",
            "format": "medium_patch", "condition": "clean_dry", "available_g": 2000, "status": "available",
            "available_until": None, "min_dimension_cm": None, "created_at": datetime(2026, 1, 1),
            "locality": "X", "seller_category": "household", "verification": "declared", "photo_paths": [],
            "is_demo": True}
    return {**base, **kw}


def test_exact_fabric_match_scores_high_with_explanation():
    ev = evaluate_lot(REQ, lot())
    assert ev.eligible
    assert ev.score == 35 + 20 + 20 + 15 + 4
    assert ev.explanation.startswith("High compatibility")
    assert "exact cotton match" in ev.explanation


def test_accepted_substitute_scores_lower():
    exact = evaluate_lot(REQ, lot())
    sub = evaluate_lot(REQ, lot(fabric_family="linen"))
    assert sub.eligible and sub.score < exact.score
    assert "accepted substitute" in sub.explanation


def test_incompatible_fabric_excluded():
    ev = evaluate_lot(REQ, lot(fabric_family="polyester"))
    assert not ev.eligible
    assert "not compatible" in ev.exclusion_reason


def test_colour_rules():
    assert not evaluate_lot(REQ, lot(colour="black")).eligible
    other = evaluate_lot(REQ, lot(colour="green"))
    assert other.eligible and other.signals["colour"] < 1.0
    assert evaluate_lot(REQ, lot(colour="red")).signals["colour"] == 1.0


def test_condition_rules():
    assert not evaluate_lot(REQ, lot(condition="stained")).eligible
    dusty = evaluate_lot(REQ, lot(condition="dusty"))
    assert dusty.eligible and dusty.signals["condition"] < 1.0
    # Contaminated is never eligible, even if a maker lists it.
    assert not evaluate_lot({**REQ, "acceptable_conditions": ["contaminated"]}, lot(condition="contaminated")).eligible


def test_unavailable_expired_and_small_pieces_excluded():
    assert not evaluate_lot(REQ, lot(status="withdrawn")).eligible
    assert not evaluate_lot(REQ, lot(available_g=0)).eligible
    assert not evaluate_lot(REQ, lot(available_until=date.today() - timedelta(days=1))).eligible
    assert not evaluate_lot({**REQ, "min_dimension_cm": 20}, lot(min_dimension_cm=10)).eligible


def test_insufficient_quantity_leaves_shortfall():
    ranked, _ = rank_lots(REQ, [lot(code="LOT-26-AAAA1", available_g=1000), lot(code="LOT-26-AAAA2", available_g=1500)])
    plan = plan_allocation(ranked, 5000)
    assert sum(g for _, g in plan) == 2500


def test_demo_scenario_matching_plan(api):
    code = new_cotton_request(api)
    body = api.get("ngo2", f"/api/requests/{code}/matches").json()
    planned = {m["lot_code"]: m["planned_g"] for m in body["matches"] if m["planned_g"]}
    assert planned == {lot_code_of("household"): 2000, lot_code_of("tailor", colour="red"): 1000,
                       lot_code_of("tailor", colour="blue"): 2000}
    assert body["shortfall_g"] == 0
    assert all(m["explanation"] for m in body["matches"])
    reasons = {e["reason"] for e in body["excluded_summary"]}
    assert "condition 'stained' is not accepted" in reasons
