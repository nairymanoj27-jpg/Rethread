"""Public identifier codes such as LOT-26-7K3QX.

Codes use the Crockford Base32 alphabet (no I, L, O or U, so codes are easy to
read aloud and hard to mistype). Five random characters give 32^5 = 33.5
million combinations per prefix per year. A UNIQUE constraint on every code
column is the final guard against collisions. UUIDs stay internal.
"""
import random
import secrets
from datetime import date

ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"
PREFIXES = {"LOT", "REQ", "COL", "PRC", "PDB", "ORD"}

_system_random = secrets.SystemRandom()


def new_code(prefix: str, rng: random.Random | None = None) -> str:
    if prefix not in PREFIXES:
        raise ValueError(f"unknown code prefix {prefix}")
    r = rng or _system_random
    year = date.today().year % 100
    suffix = "".join(r.choice(ALPHABET) for _ in range(5))
    return f"{prefix}-{year:02d}-{suffix}"


def is_valid_code(code: str, prefix: str | None = None) -> bool:
    parts = code.split("-")
    if len(parts) != 3 or not parts[1].isdigit() or len(parts[2]) != 5:
        return False
    if prefix and parts[0] != prefix:
        return False
    return parts[0] in PREFIXES and all(c in ALPHABET for c in parts[2])
