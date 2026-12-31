"""Draws the letters of the plugin once, on the computer of who builds it.

The script engine of a plugin is slow at loops over pixels, so every letter is
drawn here, in each font, style and size, and the plugin only copies them.

    python tools/atlas.py [font...]     (needs Pillow, numpy and fontTools)

A file of `assets` is: the length of a header (4 bytes, little endian), the
header in JSON, then the letters. A pixel is one byte, the number of a pair of
the header's `pairs`: how much of the pixel the letter covers, and how much the
letter and its effect cover together, 0 to 255. The pairs are in order, from
nothing to a full letter, so where two letters touch the larger number wins.
The bytes are packed: a byte n under 128 is followed by n + 1 bytes to copy,
another one by a byte to repeat n - 125 times.
"""

import io
import json
import pathlib
import sys

import numpy as np
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = pathlib.Path(__file__).parent
ASSETS = HERE.parent / "assets"
# The height of a figure, in pixels.
SIZES = {"small": 72, "medium": 144, "large": 216}
# The sizes of the words, in pixels: src/look.ts says which one goes where.
WORDS = [30, 60, 90]
STYLES = ["shadow", "outline", "glow"]
# The files of a font, the first one that has the letter is used, and its axes.
# `instead` names another drawing of a letter the font has.
FONTS = {
    "strong": (["InterVariable.ttf"], {"opsz": 32, "wght": 760}, {}),
    "light": (["InterVariable.ttf"], {"opsz": 32, "wght": 330}, {}),
    "condensed": (
        ["saira-condensed-latin-700-normal.woff", "saira-condensed-latin-ext-700-normal.woff"],
        None,
        {},
    ),
    "casual": (
        ["Recursive-VariableFont.ttf"],
        {"MONO": 0, "CASL": 1, "wght": 800, "slnt": 0, "CRSV": 0.5},
        {"0": "zero.sans", "1": "one.simple"},
    ),
}
FIGURES = "0123456789:-"
LETTERS = [
    chr(code)
    for code in [*range(0x20, 0x7F), *range(0xA1, 0x17F), 0x2013, 0x2014, 0x2019, 0x201C, 0x201D, 0x2022, 0x2026, 0x20AC]
    if code not in (0xAD, 0x149)
]


class Font:
    """The files of a font, at one size."""

    def __init__(self, name):
        files, axes, instead = FONTS[name]
        self.files = []
        for file in files:
            font = TTFont(HERE / "fonts" / file)
            font.flavor = None
            for table in font["cmap"].tables:
                table.cmap.update({ord(letter): glyph for letter, glyph in instead.items() if ord(letter) in table.cmap})
            data = io.BytesIO()
            font.save(data)
            self.files.append((data.getvalue(), set(font.getBestCmap())))
        self.axes = axes

    def at(self, size):
        """Fonts of `size` pixels, with the letters each has."""
        fonts = []
        for data, has in self.files:
            font = ImageFont.truetype(io.BytesIO(data), size, layout_engine=ImageFont.Layout.BASIC)
            if self.axes:
                order = [axis["name"] for axis in font.get_variation_axes()]
                names = [axis.axisTag for axis in TTFont(io.BytesIO(data))["fvar"].axes]
                assert len(order) == len(names)
                font.set_variation_by_axes([self.axes[name] for name in names])
            fonts.append((font, has))
        return fonts


def of(fonts, letter):
    return next((font for font, has in fonts if ord(letter) in has), None)


def reach(style, height, words=False):
    """How far the effect goes past a letter whose capitals have `height`."""
    share = {"shadow": 0.09, "outline": 0.06, "glow": 0.14 if words else 0.26}[style]
    return max(2, round(height * share))


def blur(mask, radius):
    return np.asarray(Image.fromarray(mask).filter(ImageFilter.GaussianBlur(radius)), np.float32) / 255


def drawn(font, letter, width, height, x, baseline, style, cap, words=False):
    """The pairs of a letter: an array of height x width x 2, from 0 to 1."""

    def mask(stroke=0.0):
        picture = Image.new("L", (width, height))
        ImageDraw.Draw(picture).text((x, baseline), letter, 255, font, anchor="ls", stroke_width=stroke)
        return np.asarray(picture)

    fill = mask()
    cover = fill.astype(np.float32) / 255
    if style == "shadow":
        down = max(1, round(cap * 0.03))
        effect = np.roll(blur(fill, cap * 0.022), down, axis=0) * 0.6
        effect[:down] = 0
    elif style == "outline":
        effect = mask(max(1.5, cap * 0.045)).astype(np.float32) / 255
    elif words:
        # A tight glow: a wide one would make the package several times larger.
        effect = np.clip(blur(mask(cap * 0.03), cap * 0.04) * 0.9, 0, 0.9)
    else:
        near, far = blur(mask(cap * 0.02), cap * 0.035), blur(mask(cap * 0.03), cap * 0.1)
        effect = np.clip(near * 0.75 + far * 0.6, 0, 0.9)
    return np.stack([cover, cover + (1 - cover) * effect], axis=2)


def fade(length, over):
    """1, and down to 0 over the first and the last `over` places."""
    place = np.minimum(np.arange(length) + 0.5, length - np.arange(length) - 0.5)
    ramp = np.clip(place / over, 0, 1)
    return ramp * ramp * (3 - 2 * ramp)


def figures(fonts, style, cap):
    """Each figure in a cell as wide as the widest one."""
    font = fonts[0][0]
    pad = reach(style, cap)
    boxes = {letter: font.getbbox(letter, anchor="ls") for letter in FIGURES}
    wide = lambda letter: boxes[letter][2] - boxes[letter][0]
    # Between two figures: a little of their size, and what an outline takes.
    apart = round(cap * {"shadow": 0.1, "outline": 0.15, "glow": 0.17}[style])
    digit = max(wide(letter) for letter in "0123456789") + apart
    height = cap + 2 * pad
    cells = {}
    for letter in FIGURES:
        width = wide(letter) + apart if letter == ":" else digit
        left, top, right, bottom = boxes[letter]
        x = (width - (right - left)) / 2 - left
        baseline = pad + cap
        if letter in ":-":
            baseline = pad + cap / 2 - (top + bottom) / 2
        pairs = drawn(font, letter, width, height, round(x), round(baseline), style, cap)
        if style != "outline":
            # What reaches the next cell stops there: let it fade.
            effect = (pairs[..., 1] - pairs[..., 0]) * fade(width, apart * 0.9)
            pairs[..., 1] = pairs[..., 0] + effect
        cells[letter] = (width, 0, 0, pairs)
    return cells, pad


def letters(fonts, style, em, cap):
    """Each letter in the box it needs: advance, left and top of the box."""
    pad = reach(style, cap, True)
    found = {}
    up = round(em * 1.3)
    height = up + round(em * 0.45) + 2 * pad
    for letter in LETTERS:
        font = of(fonts, letter)
        assert font, f"{letter!r} is in no file"
        advance = font.getlength(letter) + (cap * 0.05 if style == "outline" else 0)
        width = round(advance + em) + 2 * pad
        x = pad + round(em / 2)
        pairs = drawn(font, letter, width, height, x, pad + up, style, cap, True)
        seen = pairs[..., 1] > 1 / 255
        rows, columns = np.flatnonzero(seen.any(1)), np.flatnonzero(seen.any(0))
        if not len(rows):
            found[letter] = (advance, 0, 0, pairs[:0, :0])
            continue
        top, bottom, left, right = rows[0], rows[-1] + 1, columns[0], columns[-1] + 1
        assert top > 0 and left > 0 and bottom < height and right < width, letter
        # Its place is from the pen, and from the baseline.
        found[letter] = (advance, left - x, top - pad - up, pairs[top:bottom, left:right])
    return found


def nearest(pairs, table):
    distance = (pairs[:, 0, None] - table[None, :, 0]) ** 2 + (pairs[:, 1, None] - table[None, :, 1]) ** 2
    return distance.argmin(1)


def palette(pixels):
    """The 256 pairs nearest to all of `pixels`, from nothing to a full letter."""
    found, count = np.unique(pixels, axis=0, return_counts=True)
    points, weight = found.astype(np.float32), np.sqrt(count)
    kept = np.array([[0, 0], [0, 255], [255, 255]], np.float32)
    if len(points) <= 253:
        table = np.unique(np.concatenate([kept, points]), axis=0)
    else:
        order = np.lexsort((points[:, 0], points[:, 1]))
        shares = np.cumsum(weight[order])
        places = np.searchsorted(shares, np.linspace(0, shares[-1], 253, endpoint=False))
        table = points[order][places].copy()
        for _ in range(12):
            near = nearest(points, table)
            total = np.bincount(near, weight, len(table))
            for axis in (0, 1):
                mean = np.bincount(near, weight * points[:, axis], len(table)) / np.maximum(total, 1e-9)
                table[:, axis] = np.where(total > 0, mean, table[:, axis])
        table = np.concatenate([kept, table])
    table = np.unique(np.round(table), axis=0)
    return table[np.lexsort((table[:, 1], 2 * table[:, 0] + table[:, 1]))]


def packed(line):
    """The bytes of a letter, packed."""
    data, out, at, start = line.tobytes(), bytearray(), 0, 0

    def copy(until):
        for first in range(start, until, 128):
            part = data[first : min(first + 128, until)]
            out.append(len(part) - 1)
            out.extend(part)

    while at < len(data):
        end = at
        while end < len(data) and data[end] == data[at]:
            end += 1
        if end - at >= 4:
            copy(at)
            run = end - at
            while run >= 3:
                part = min(run, 130)
                out.extend((part + 125, data[at]))
                run -= part
            start = end - run
        at = end
    copy(len(data))
    return bytes(out)


def write(file, header, found):
    """Write the letters of `found` to one file."""
    whole = {letter: np.round(glyph[3] * 255).astype(np.uint8) for letter, glyph in found.items()}
    pixels = np.concatenate([pairs.reshape(-1, 2) for pairs in whole.values()])
    table = palette(pixels)
    lookup = np.zeros((256, 256), np.uint8)
    used = np.unique(pixels, axis=0)
    lookup[used[:, 0], used[:, 1]] = nearest(used.astype(np.float32), table)
    blob, boxes = bytearray(), {}
    for letter, pairs in whole.items():
        advance, left, up, _ = found[letter]
        data = packed(lookup[pairs[..., 0], pairs[..., 1]]) if pairs.size else b""
        # Advance, left, top, width, height, where its bytes start and how many.
        box = [round(float(advance), 2), int(left), int(up), pairs.shape[1], pairs.shape[0], len(blob), len(data)]
        boxes[letter] = box
        blob.extend(data)
    header = {**header, "pairs": table.astype(int).ravel().tolist(), "letters": boxes}
    head = json.dumps(header, separators=(",", ":")).encode("ascii")
    (ASSETS / f"{file}.bin").write_bytes(len(head).to_bytes(4, "little") + head + blob)
    return 4 + len(head) + len(blob)


def main():
    ASSETS.mkdir(exist_ok=True)
    total = 0
    for name in sys.argv[1:] or FONTS:
        font = Font(name)
        # The height of a 0 for a font of 1 pixel.
        cap = -font.at(1000)[0][0].getbbox("0", anchor="ls")[1] / 1000
        for style in STYLES:
            sizes = []
            for size, height in SIZES.items():
                cells, pad = figures(font.at(height / cap), style, height)
                sizes.append(write(f"figures-{name}-{style}-{size}", {"cap": height, "pad": pad}, cells))
            for em in WORDS:
                height = round(em * cap)
                found = letters(font.at(em), style, em, em * cap)
                pad = reach(style, em * cap, True)
                sizes.append(write(f"words-{name}-{style}-{em}", {"cap": height, "pad": pad}, found))
            total += sum(sizes)
            print(name, style, sizes)
    print(total)


if __name__ == "__main__":
    main()
