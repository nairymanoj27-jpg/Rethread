"""Route suggestion: nearest-neighbour heuristic over Haversine distances.

This is NOT an optimal route (that is the travelling-salesman problem). From
the current position we repeatedly drive to the closest unvisited stop, then
finish at the hub. It is simple, deterministic and good enough for a handful
of stops. Distances are straight-line ("as the crow flies"), not road distance.
"""
import math
from dataclasses import dataclass

ROUTE_LABEL = "Suggested route (nearest-neighbour heuristic)"
EARTH_RADIUS_M = 6_371_000


def haversine_m(a: tuple[float, float], b: tuple[float, float]) -> float:
    lat1, lng1 = map(math.radians, a)
    lat2, lng2 = map(math.radians, b)
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lng2 - lng1) / 2) ** 2
    return 2 * EARTH_RADIUS_M * math.asin(math.sqrt(h))


@dataclass
class Route:
    order: list[str]          # stop keys in visiting order
    legs_m: list[int]         # distance of each leg; last leg is to the end point
    total_m: int


def nearest_neighbour_route(start: tuple[float, float], stops: dict[str, tuple[float, float]],
                            end: tuple[float, float] | None = None) -> Route:
    remaining = dict(stops)
    position = start
    order: list[str] = []
    legs: list[int] = []
    while remaining:
        # Tie-break on key so the result is deterministic.
        key = min(remaining, key=lambda k: (haversine_m(position, remaining[k]), k))
        legs.append(round(haversine_m(position, remaining[key])))
        position = remaining.pop(key)
        order.append(key)
    if end is not None:
        legs.append(round(haversine_m(position, end)))
    return Route(order=order, legs_m=legs, total_m=sum(legs))
