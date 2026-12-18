#!/usr/bin/env python3
"""Draws the extension icons (a simple bridge on a rounded tile) as PNG and SVG.

Development helper only; the generated files live in extension/icons/.
Usage: python3 scripts/make-icons.py   (needs Pillow)
"""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "extension" / "icons"
OUT.mkdir(parents=True, exist_ok=True)

# Geometry on a 96×96 grid: a suspension bridge (two towers, a cable, a deck).
TILE_R = 22
W = 7                                  # stroke width
TOWERS = [(27, 20, 34, 78), (62, 20, 69, 78)]
DECK = (10, 55, 86, 62)
CABLE_BOX = (30.5, -2, 65.5, 48)       # main cable: lower half of this ellipse
SIDE_CABLES = [((30.5, 22), (12, 55)), ((65.5, 22), (84, 55))]

COLORS = {
    "on": ("#c2410c", "#ffffff"),   # orange tile: Claude may act
    "off": ("#6b7280", "#ffffff"),  # grey tile: paused
}


def draw(size, tile, ink):
    ss = 8
    s = size * ss / 96
    img = Image.new("RGBA", (size * ss, size * ss), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    sc = lambda box: tuple(round(v * s) for v in box)
    w = round(W * s)
    d.rounded_rectangle(sc((0, 0, 96, 96)), radius=round(TILE_R * s), fill=tile)
    d.arc(sc(CABLE_BOX), start=0, end=180, fill=ink, width=w)
    for a, b in SIDE_CABLES:
        d.line(sc(a + b), fill=ink, width=w)
    for t in TOWERS:
        d.rectangle(sc(t), fill=ink)
    d.rounded_rectangle(sc(DECK), radius=round(3 * s), fill=ink)
    return img.resize((size, size), Image.LANCZOS)


def svg(tile, ink):
    x0, y0, x1, y1 = CABLE_BOX
    rx, ry = (x1 - x0) / 2 - W / 2, (y1 - y0) / 2 - W / 2
    cy = (y0 + y1) / 2
    parts = [f'<rect width="96" height="96" rx="{TILE_R}" fill="{tile}"/>']
    parts.append(f'<path d="M{x0 + W / 2} {cy} A{rx} {ry} 0 0 0 {x1 - W / 2} {cy}" fill="none" stroke="{ink}" stroke-width="{W}"/>')
    for (ax, ay), (bx, by) in SIDE_CABLES:
        parts.append(f'<line x1="{ax}" y1="{ay}" x2="{bx}" y2="{by}" stroke="{ink}" stroke-width="{W}"/>')
    for a, b, c, e in TOWERS:
        parts.append(f'<rect x="{a}" y="{b}" width="{c - a}" height="{e - b}" fill="{ink}"/>')
    parts.append(f'<rect x="{DECK[0]}" y="{DECK[1]}" width="{DECK[2] - DECK[0]}" height="{DECK[3] - DECK[1]}" rx="3" fill="{ink}"/>')
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">' + "".join(parts) + "</svg>\n"


for state, (tile, ink) in COLORS.items():
    for size in (16, 32, 48, 96, 128):
        draw(size, tile, ink).save(OUT / f"{state}-{size}.png")
    (OUT / f"{state}.svg").write_text(svg(tile, ink))
print("icons written to", OUT)
