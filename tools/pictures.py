"""Puts what the plugin drew side by side: see tools/pictures.mjs."""

import pathlib

import numpy as np
from PIL import Image

ROOT = pathlib.Path(__file__).parent.parent
DRAWN = ROOT / "dist" / "pictures"


def back(width, height, one, other):
    """A quiet background, between two colors, with a little light at the top."""
    y, x = np.mgrid[0:height, 0:width]
    along = ((x / width + y / height) / 2)[..., None]
    color = np.array(one) * (1 - along) + np.array(other) * along
    light = np.exp(-(((x / width - 0.3) / 0.35) ** 2 + ((y / height - 0.1) / 0.5) ** 2))[..., None]
    noise = np.random.default_rng(1).normal(0, 0.8, (height, width, 1))
    return Image.fromarray((color + 28 * light + noise).clip(0, 255).astype(np.uint8)).convert("RGBA")


def put(sheet, name, middle, top, scale=1.0):
    picture = Image.open(DRAWN / f"{name}.png").convert("RGBA")
    if scale != 1:
        # By premultiplied alpha, as a scene does.
        size = (round(picture.width * scale), round(picture.height * scale))
        picture = picture.convert("RGBa").resize(size, Image.LANCZOS).convert("RGBA")
    sheet.alpha_composite(picture, (round(middle - picture.width / 2), round(top - picture.height / 2)))


def save(sheet, name):
    sheet.convert("RGB").save(ROOT / "listing" / f"{name}.png", optimize=True)


banner = back(1600, 900, (38, 24, 74), (12, 14, 30))
put(banner, "starting", 470, 450, 0.62)
put(banner, "break", 1170, 215, 0.8)
put(banner, "ending", 1170, 495, 0.8)
put(banner, "hours", 1170, 740, 0.95)
save(banner, "banner")

fonts = back(1600, 900, (22, 38, 60), (14, 12, 30))
for at, name in enumerate(["strong", "light", "condensed", "casual"]):
    put(fonts, name, 430 + 740 * (at % 2), 250 + 400 * (at // 2), 0.95)
save(fonts, "fonts")

styles = back(1600, 900, (92, 70, 130), (40, 92, 110))
for at, name in enumerate(["plain", "shadow", "outline", "glow"]):
    put(styles, name, 430 + 740 * (at % 2), 250 + 400 * (at // 2), 0.95)
save(styles, "styles")

more = back(1600, 900, (60, 34, 24), (16, 14, 30))
put(more, "stopwatch", 420, 450, 0.9)
put(more, "message", 1170, 450, 0.9)
save(more, "more")
