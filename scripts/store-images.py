#!/usr/bin/env python3
"""Builds the addons.mozilla.org screenshots (1280×800 PNG) from the output of
scripts/screenshots.mjs. Development helper only (needs Pillow and Noto Sans).

Usage:
  node scripts/screenshots.mjs dist/screens
  LOCALE=es-ES SCHEME=light node scripts/screenshots.mjs dist/screens-es
  python3 scripts/store-images.py
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
FONT = "/usr/share/fonts/truetype/noto/NotoSans-{}.ttf"
W, H = 1280, 800

TEXT = {
    "en": {
        "states": "Always clear about what Claude can do",
        "sub": "Paused · Waiting for Claude Code · Needs a token · Connected",
        "labels": ["Paused", "Waiting", "Needs a token", "Connected"],
    },
    "es": {
        "states": "Siempre claro sobre lo que Claude puede hacer",
        "sub": "En pausa · Esperando a Claude Code · Falta el token · Conectado",
        "labels": ["En pausa", "Esperando", "Falta el token", "Conectado"],
    },
}


def font(weight, size):
    return ImageFont.truetype(FONT.format(weight), size)


def states_sheet(src, lang, scheme):
    bg, fg, muted = ("#f3f4f7", "#1b1e24", "#59616e") if scheme == "light" else ("#141318", "#f4f4f7", "#b6b6c2")
    c = Image.new("RGB", (W, H), bg)
    d = ImageDraw.Draw(c)
    t = TEXT[lang]
    d.text((W // 2, 64), t["states"], font=font("Bold", 34), fill=fg, anchor="mm")
    d.text((W // 2, 108), t["sub"], font=font("Regular", 18), fill=muted, anchor="mm")
    names = ["paused", "no-bridge", "no-token", "connected"]
    ims = [Image.open(src / f"popup-{n}-{scheme}.png").convert("RGB") for n in names]
    gap = 22
    scale = min(1.0, (H - 200) / max(i.height for i in ims), (W - 64 - gap * (len(ims) - 1)) / sum(i.width for i in ims))
    ims = [i.resize((round(i.width * scale), round(i.height * scale)), Image.LANCZOS) for i in ims]
    total = sum(i.width for i in ims) + gap * (len(ims) - 1)
    x = (W - total) // 2
    for im, label in zip(ims, t["labels"]):
        shadow = Image.new("RGBA", (im.width + 16, im.height + 16), (0, 0, 0, 0))
        ImageDraw.Draw(shadow).rounded_rectangle((8, 10, im.width + 8, im.height + 10), 12, fill=(0, 0, 0, 40))
        c.paste(shadow, (x - 8, 150 - 6), shadow)
        mask = Image.new("L", im.size, 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, im.width - 1, im.height - 1), 12, fill=255)
        c.paste(im, (x, 150), mask)
        d.text((x + im.width // 2, 150 + im.height + 24), label, font=font("Bold", 16), fill=muted, anchor="mm")
        x += im.width + gap
    return c


def fit(path):
    im = Image.open(path).convert("RGB")
    if im.size != (W, H):
        im = im.crop((0, 0, W, H)) if im.width >= W and im.height >= H else im.resize((W, H))
    return im


for lang, src, schemes in (("en", ROOT / "dist/screens", ("light", "dark")), ("es", ROOT / "dist/screens-es", ("light",))):
    out = ROOT / "store/screenshots" / lang
    out.mkdir(parents=True, exist_ok=True)
    n = 1
    for scheme in schemes:
        fit(src / f"store-popup-{scheme}.png").save(out / f"{n:02d}-controlled-tab-{scheme}.png"); n += 1
        states_sheet(src, lang, scheme).save(out / f"{n:02d}-states-{scheme}.png"); n += 1
    fit(src / "options-light.png").save(out / f"{n:02d}-settings.png"); n += 1
    fit(src / f"log-{schemes[-1]}.png").save(out / f"{n:02d}-activity-log.png"); n += 1
    print(lang, sorted(p.name for p in out.iterdir()))
