"""Rate card and payout calculation.

Every rupee is derived from ONE number: the weight confirmed at the hub
(collection_stops.received_g). Hub staff record it, and the batch's collector
cannot confirm their own receipt, so nobody in the chain can inflate a payout.
Nothing is stored: payouts are recomputed from recorded weights, so they can
always be audited against the inventory ledger.

The rates are illustrative demo values (Rs per kg), not market research. In a
real deployment each city partner would publish its own card.
"""
import math

RATES_INR_PER_KG = {
    "supplier": 12,   # household or tailor whose offcuts were collected
    "partner": 18,    # NGO collection partner: pickup, sorting, processing
    "platform": 5,    # Rethread operations
}
MAKER_PRICE_INR_PER_KG = sum(RATES_INR_PER_KG.values())

RATE_NOTE = ("Illustrative demo rates. Every payout is calculated from the weight confirmed at the hub, "
             "which the collector of a batch cannot confirm themselves.")


def inr(grams: int | None, party: str) -> int:
    """Whole rupees owed to `party` for `grams` of hub-confirmed material."""
    return round((grams or 0) * RATES_INR_PER_KG[party] / 1000)


def maker_estimate(required_g: int) -> dict:
    """Upper-bound cost for a request; the maker only pays for weight that reaches the hub."""
    return {
        "price_inr_per_kg": MAKER_PRICE_INR_PER_KG,
        "supplier_inr_per_kg": RATES_INR_PER_KG["supplier"],
        "estimated_max_inr": math.ceil(required_g * MAKER_PRICE_INR_PER_KG / 1000),
        "note": "You pay only for weight confirmed at the hub, never more than this estimate.",
    }


def rate_card() -> dict:
    return {"rates_inr_per_kg": RATES_INR_PER_KG, "maker_price_inr_per_kg": MAKER_PRICE_INR_PER_KG,
            "note": RATE_NOTE}
