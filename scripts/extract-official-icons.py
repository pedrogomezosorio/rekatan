#!/usr/bin/env python3
"""Generate crisp 128x128 circular PNG medallion icons cropped deterministically
from the official scanned Catan assets in public/assets/.
"""

from __future__ import annotations

from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "public" / "assets"
ICONS_DIR = ASSETS / "icons"
SIZE = 128
SUPERSAMPLE = 4


def make_circular_medallion(img: Image.Image, crop_box: tuple[int, int, int, int] | None = None) -> Image.Image:
    work = img.convert("RGBA")
    if crop_box is not None:
        work = work.crop(crop_box)

    hi_size = SIZE * SUPERSAMPLE
    resized = work.resize((hi_size, hi_size), Image.Resampling.LANCZOS)

    # Smooth circular alpha mask
    mask = Image.new("L", (hi_size, hi_size), 0)
    mask_draw = ImageDraw.Draw(mask)
    inset = 2 * SUPERSAMPLE
    mask_draw.ellipse((inset, inset, hi_size - inset - 1, hi_size - inset - 1), fill=255)

    # Apply mask to image
    out = Image.new("RGBA", (hi_size, hi_size), (0, 0, 0, 0))
    out.paste(resized, (0, 0), mask)

    # Subtle 2px warm antique-brass rim + thin dark inner hairline
    rim_draw = ImageDraw.Draw(out)
    rim_draw.ellipse(
        (inset, inset, hi_size - inset - 1, hi_size - inset - 1),
        outline=(200, 155, 60, 235),
        width=2 * SUPERSAMPLE,
    )
    inner_inset = inset + 2 * SUPERSAMPLE
    rim_draw.ellipse(
        (inner_inset, inner_inset, hi_size - inner_inset - 1, hi_size - inner_inset - 1),
        outline=(26, 17, 10, 120),
        width=1 * SUPERSAMPLE,
    )

    return out.resize((SIZE, SIZE), Image.Resampling.LANCZOS)


def main() -> None:
    ICONS_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Five base resources from 309x480 official card scans
    for name in ("wood", "brick", "sheep", "wheat", "ore"):
        src = ASSETS / "cards" / f"{name}.webp"
        with Image.open(src) as im:
            medallion = make_circular_medallion(im, (52, 138, 257, 343))
            medallion.save(ICONS_DIR / f"{name}.png", format="PNG", optimize=True)

    # 2. Three Cities & Knights commodities from 152x227 official scans
    for name in ("paper", "cloth", "coin"):
        src = ASSETS / "resources" / f"{name}.webp"
        with Image.open(src) as im:
            medallion = make_circular_medallion(im, (22, 59, 130, 167))
            medallion.save(ICONS_DIR / f"{name}.png", format="PNG", optimize=True)

    # 3. Generic 3:1 Harbor icon from official white-sailed ship token
    with Image.open(ASSETS / "explorers-pirates" / "tokens" / "ship_white.webp") as im:
        medallion = make_circular_medallion(im, None)
        medallion.save(ICONS_DIR / "harbor_generic.png", format="PNG", optimize=True)

    # 4. Cities & Knights Event Die icons from official barbarian token and progress backs
    with Image.open(ASSETS / "barbarians" / "tokens" / "barbarian_token.webp") as im:
        medallion = make_circular_medallion(im, None)
        medallion.save(ICONS_DIR / "event_barbarian.png", format="PNG", optimize=True)

    for branch in ("science", "politics", "trade"):
        src = ASSETS / "cities-knights" / "progress" / f"{branch}_back.webp"
        with Image.open(src) as im:
            medallion = make_circular_medallion(im, (16, 80, 136, 200))
            medallion.save(ICONS_DIR / f"event_{branch}.png", format="PNG", optimize=True)

    print("Generated official PNG icons in", ICONS_DIR)


if __name__ == "__main__":
    main()
