"""Controlled vocabularies shared by validation, matching and the UI.

These lists mirror the CHECK constraints / domains in db/init/001_schema.sql.
"""
from typing import Literal

FABRICS = ("cotton", "denim", "polyester", "nylon", "wool", "silk", "linen", "viscose",
           "elastane_blend", "mixed", "unknown")
FORMATS = ("large_patch", "medium_patch", "small_patch", "strip", "narrow_strip", "trim", "mixed_pieces")
CONDITIONS = ("clean_dry", "dusty", "stained", "damaged", "wet", "contaminated", "unknown")
COLOURS = ("white", "black", "grey", "red", "pink", "orange", "yellow", "green", "blue", "navy",
           "purple", "brown", "beige", "multicolour", "printed")
SELLER_CATEGORIES = ("household", "tailoring_shop", "workshop")
MAKER_TYPES = ("artist", "design_student", "independent_maker", "small_business", "ngo", "other")
ORG_CATEGORIES = ("ngo", "social_enterprise", "community_group", "recycler", "other")
PRODUCT_TYPES = ("patchwork_bag", "purse", "pouch", "hair_accessory", "fabric_jewellery", "home_decor", "clothing",
                 "other")
REJECTION_REASONS = ("stained", "damaged", "wet_or_mould", "contaminated", "wrong_fabric", "too_small", "other")
VERIFICATION_RANK = {"declared": 0, "collector_inspected": 1, "processor_verified": 2}

# Listing and pickup minimums (grams). An NGO collects only once a pickup is worth the trip.
MIN_LISTING_G = 2000
MIN_PICKUP_G = {"ngo": 5000}   # by maker_type; everyone else
MIN_PICKUP_DEFAULT_G = 2000


def min_pickup_g(maker_type: str | None) -> int:
    return MIN_PICKUP_G.get(maker_type or "", MIN_PICKUP_DEFAULT_G)

Fabric = Literal["cotton", "denim", "polyester", "nylon", "wool", "silk", "linen", "viscose",
                 "elastane_blend", "mixed", "unknown"]
Format = Literal["large_patch", "medium_patch", "small_patch", "strip", "narrow_strip", "trim", "mixed_pieces"]
# Lots may also say "other" and describe it in words; requests use the fixed lists above.
LotFabric = Literal["cotton", "denim", "polyester", "nylon", "wool", "silk", "linen", "viscose",
                    "elastane_blend", "mixed", "unknown", "other"]
LotFormat = Literal["large_patch", "medium_patch", "small_patch", "strip", "narrow_strip", "trim", "mixed_pieces",
                    "other"]
LotColour = Literal["white", "black", "grey", "red", "pink", "orange", "yellow", "green", "blue", "navy",
                    "purple", "brown", "beige", "multicolour", "printed", "other"]
Condition = Literal["clean_dry", "dusty", "stained", "damaged", "wet", "contaminated", "unknown"]
AcceptableCondition = Literal["clean_dry", "dusty", "stained", "damaged", "wet", "unknown"]
Colour = Literal["white", "black", "grey", "red", "pink", "orange", "yellow", "green", "blue", "navy",
                 "purple", "brown", "beige", "multicolour", "printed"]
SellerCategory = Literal["household", "tailoring_shop", "workshop"]
MakerType = Literal["artist", "design_student", "independent_maker", "small_business", "ngo", "other"]
OrgCategory = Literal["ngo", "social_enterprise", "community_group", "recycler", "other"]
ProductType = Literal["patchwork_bag", "purse", "pouch", "hair_accessory", "fabric_jewellery", "home_decor", "clothing",
                      "other"]
RejectionReason = Literal["stained", "damaged", "wet_or_mould", "contaminated", "wrong_fabric", "too_small", "other"]

LABELS = {
    "elastane_blend": "elastane blend",
    "clean_dry": "clean and dry",
    "large_patch": "large patch",
    "medium_patch": "medium patch",
    "small_patch": "small patch",
    "narrow_strip": "narrow strip",
    "mixed_pieces": "mixed pieces",
    "tailoring_shop": "tailoring shop",
}


def label(value: str) -> str:
    return LABELS.get(value, value.replace("_", " "))
