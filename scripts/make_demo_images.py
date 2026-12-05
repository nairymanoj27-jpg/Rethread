"""Generate the illustrated product images used by the seeded marketplace.

Each product is a silhouette filled with a patchwork of its fabric colours and a
dashed stitch line, written as an SVG to web/public/demo/<name>.svg. They are
original drawings (no stock photos), so there is no licensing question. Makers
replace them with real photos through the product photo upload.

Usage:  python scripts/make_demo_images.py
"""
import random
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "web" / "public" / "demo"

# name: (background, palette, silhouette paths in a 400x400 box, extra decoration)
DENIM = ["#1f3b63", "#2f5486", "#3e6aa3", "#5a83b8", "#24406b"]
LINEN = ["#d8cbb3", "#c9b99c", "#b9b3a8", "#a7a39b", "#e3d8c4"]
SILK = ["#c2185b", "#e0457b", "#f48fb1", "#b71c4a", "#ff8a65"]
COTTON = ["#f2b632", "#e9a21b", "#2a7f62", "#d6553a", "#3d5a80", "#f7d26a"]

ITEMS = {
    "denim-pouch": ("#e8eef6", DENIM, ["M80 140 h240 a20 20 0 0 1 20 20 v120 a30 30 0 0 1 -30 30 h-220 a30 30 0 0 1 -30 -30 v-120 a20 20 0 0 1 20 -20z"],
                    '<rect x="80" y="132" width="240" height="14" rx="7" fill="#c9a227"/><circle cx="300" cy="139" r="10" fill="#e6c34a"/>'),
    "denim-sleeve": ("#e6edf5", DENIM, ["M70 110 h260 a18 18 0 0 1 18 18 v170 a18 18 0 0 1 -18 18 h-260 a18 18 0 0 1 -18 -18 v-170 a18 18 0 0 1 18 -18z"],
                     '<path d="M70 150 h278" stroke="#c9a227" stroke-width="6"/>'),
    "coasters": ("#f1ece2", LINEN, ["M70 90 h110 v110 h-110z", "M220 90 h110 v110 h-110z", "M70 230 h110 v110 h-110z",
                                    "M220 230 h110 v110 h-110z"], ""),
    "apron": ("#efe9dd", LINEN, ["M150 70 h100 v60 l70 40 v190 a20 20 0 0 1 -20 20 h-200 a20 20 0 0 1 -20 -20 v-190 l70 -40z"],
              '<path d="M150 70 q50 -50 100 0" stroke="#8a7f6d" stroke-width="6" fill="none"/><rect x="160" y="250" width="80" height="50" rx="6" fill="none" stroke="#8a7f6d" stroke-width="4" stroke-dasharray="6 5"/>'),
    "cushion": ("#efebe3", LINEN, ["M80 90 q120 -20 240 0 q20 120 0 240 q-120 20 -240 0 q-20 -120 0 -240z"], ""),
    "potli": ("#fbe9ee", SILK, ["M200 120 c-90 0 -130 70 -120 140 c10 60 60 90 120 90 c60 0 110 -30 120 -90 c10 -70 -30 -140 -120 -140z"],
              '<path d="M150 125 q50 -40 100 0" stroke="#c9a227" stroke-width="6" fill="none"/><circle cx="150" cy="128" r="9" fill="#e6c34a"/><circle cx="250" cy="128" r="9" fill="#e6c34a"/><path d="M200 112 l-20 -50 M200 112 l20 -50" stroke="#c9a227" stroke-width="4"/>'),
    "scrunchies": ("#fdecef", SILK, ["M70 200 a60 60 0 1 0 120 0 a60 60 0 1 0 -120 0z M100 200 a30 30 0 1 1 60 0 a30 30 0 1 1 -60 0z",
                                     "M210 150 a60 60 0 1 0 120 0 a60 60 0 1 0 -120 0z M240 150 a30 30 0 1 1 60 0 a30 30 0 1 1 -60 0z",
                                     "M200 270 a60 60 0 1 0 120 0 a60 60 0 1 0 -120 0z M230 270 a30 30 0 1 1 60 0 a30 30 0 1 1 -60 0z"], ""),
    "jhumka": ("#fdeef2", SILK, ["M110 170 a35 35 0 1 1 70 0 a35 35 0 1 1 -70 0z M95 260 q50 -80 100 0 z",
                                 "M220 170 a35 35 0 1 1 70 0 a35 35 0 1 1 -70 0z M205 260 q50 -80 100 0 z"],
               '<path d="M145 95 v40 M255 95 v40" stroke="#c9a227" stroke-width="5"/><g fill="#e6c34a"><circle cx="100" cy="272" r="6"/><circle cx="125" cy="280" r="6"/><circle cx="150" cy="283" r="6"/><circle cx="175" cy="280" r="6"/><circle cx="190" cy="272" r="6"/><circle cx="210" cy="272" r="6"/><circle cx="235" cy="280" r="6"/><circle cx="260" cy="283" r="6"/><circle cx="285" cy="280" r="6"/><circle cx="300" cy="272" r="6"/></g>'),
    "kurta": ("#fdf3dc", COTTON, ["M160 60 h80 l20 20 l80 30 l30 110 l-45 15 l-25 -70 v185 h-200 v-185 l-25 70 l-45 -15 l30 -110 l80 -30z"],
              '<path d="M185 60 l15 50 l15 -50" stroke="#7a4b12" stroke-width="5" fill="none"/>'),
    "runner": ("#fbf2dc", COTTON, ["M40 150 h320 v100 h-320z"],
               '<g stroke="#7a4b12" stroke-width="3">' + "".join(f'<path d="M{x} 250 v22"/>' for x in range(50, 360, 16)) + "</g>"),
    "frock": ("#fdf1db", COTTON, ["M165 70 h70 l25 20 l35 15 l-15 55 l-20 -10 l60 190 h-250 l60 -190 l-20 10 l-15 -55 l35 -15z"],
              '<path d="M150 170 h100" stroke="#7a4b12" stroke-width="5"/>'),
    "jhola": ("#fcf1d8", COTTON, ["M80 160 h240 v170 a20 20 0 0 1 -20 20 h-200 a20 20 0 0 1 -20 -20z"],
              '<path d="M120 160 c0 -110 160 -110 160 0" stroke="#7a4b12" stroke-width="16" fill="none" stroke-linecap="round"/>'),
}


def patchwork(rng: random.Random, palette: list[str]) -> str:
    """Irregular grid of fabric patches covering the whole canvas."""
    parts, y = [], 0
    while y < 400:
        h = rng.choice([40, 50, 60, 70])
        x = 0
        while x < 400:
            w = rng.choice([40, 50, 60, 80])
            parts.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{rng.choice(palette)}"/>')
            if rng.random() < 0.3:  # a few printed patches with dots
                parts.append(f'<circle cx="{x + w / 2}" cy="{y + h / 2}" r="5" fill="#ffffff" opacity="0.35"/>')
            x += w
        y += h
    return "".join(parts)


def svg(name: str, bg: str, palette: list[str], paths: list[str], extra: str) -> str:
    rng = random.Random(name)  # deterministic per product
    shape = "".join(f'<path d="{p}" fill-rule="evenodd"/>' for p in paths)
    outline = "".join(f'<path d="{p}" fill="none" fill-rule="evenodd" stroke="#ffffff" stroke-opacity="0.85" '
                      f'stroke-width="3" stroke-dasharray="7 6"/>' for p in paths)
    shadow = "".join(f'<path d="{p}" fill="#000" opacity="0.12" fill-rule="evenodd"/>' for p in paths)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" role="img" aria-label="{name}">'
            f'<rect width="400" height="400" fill="{bg}"/>'
            f'<defs><clipPath id="s">{shape}</clipPath></defs>'
            f'<g transform="translate(6 8)">{shadow}</g>'
            f'<g clip-path="url(#s)">{patchwork(rng, palette)}'
            f'<g stroke="#ffffff" stroke-opacity="0.25" stroke-width="2">'
            + "".join(f'<path d="M0 {y} H400"/>' for y in range(0, 400, 50)) + "</g></g>"
            f'{outline}{extra}</svg>')


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for name, (bg, palette, paths, extra) in ITEMS.items():
        (OUT / f"{name}.svg").write_text(svg(name, bg, palette, paths, extra), encoding="utf-8")
    print(f"Wrote {len(ITEMS)} images to {OUT}")


if __name__ == "__main__":
    main()
