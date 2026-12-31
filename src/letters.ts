// The letters `tools/atlas.py` drew: how a file of `assets` is read, and how
// letters become pixels.
import { mixed, pixel, type Color } from "./colors.ts";

type Box = readonly [advance: number, left: number, top: number, width: number, height: number, start: number, bytes: number];

export interface Letters {
  /** The height of a capital or of a figure. */
  cap: number;
  /** How far the effect goes around it. */
  pad: number;
  /** For each of the 256 values of a pixel: the letter's share of it, and that of the letter with its effect, 0 to 255. */
  pairs: number[];
  letters: Record<string, Box>;
  data: Uint8Array;
}

/** Pixels ready to be copied. */
export interface Tile {
  width: number;
  height: number;
  pixels: Uint32Array;
}

export function readLetters(file: Uint8Array): Letters {
  const length = file[0]! | (file[1]! << 8) | (file[2]! << 16);
  let head = "";
  for (let at = 4; at < 4 + length; at += 4096) {
    head += String.fromCharCode(...file.subarray(at, Math.min(at + 4096, 4 + length)));
  }
  return { ...(JSON.parse(head) as Omit<Letters, "data">), data: file.subarray(4 + length) };
}

/** The pixel of each of the 256 values, over the background. `effect` is nothing for plain letters. */
export function paletteOf(letters: Letters, fill: Color, effect: Color | null, back: Color): Uint32Array {
  const palette = new Uint32Array(256);
  for (let at = 0; at * 2 < letters.pairs.length; at += 1) {
    const inside = letters.pairs[at * 2]! / 255;
    const around = letters.pairs[at * 2 + 1]! / 255 - inside;
    palette[at] = pixel(mixed(back, effect ? [[effect, around], [fill, inside]] : [[fill, inside]]));
  }
  return palette;
}

/** One letter as pixels: most of it is runs of one color, which are fast to fill. */
export function letterTile({ letters, data }: Letters, letter: string, palette: Uint32Array): Tile {
  const [, , , width, height, start, bytes] = letters[letter]!;
  const pixels = new Uint32Array(width * height);
  let to = 0;
  for (let at = start; at < start + bytes; ) {
    const count = data[at]!;
    if (count < 128) {
      for (const end = at + count + 2; (at += 1) < end; to += 1) pixels[to] = palette[data[at]!]!;
    } else {
      pixels.fill(palette[data[at + 1]!]!, to, to + count - 125);
      to += count - 125;
      at += 2;
    }
  }
  return { width, height, pixels };
}

/** `text` with the letters there are: a space for the others. */
export function known(letters: Letters, text: string): string[] {
  return Array.from(text, (letter) => (letters.letters[letter] ? letter : " "));
}

export function widthOf(letters: Letters, text: readonly string[]): number {
  const wide = text.reduce((sum, letter) => sum + letters.letters[letter]![0], 0);
  return Math.ceil(wide) + 2 * letters.pad;
}

/** `text` as it fits in `most` pixels, ended by "…" when it does not. */
export function cut(letters: Letters, text: string[], most: number): string[] {
  if (widthOf(letters, text) <= most) return text;
  let kept = text;
  while (kept.length > 0 && widthOf(letters, [...kept, "…"]) > most) kept = kept.slice(0, -1);
  return [...kept, "…"];
}

/** A line of words: `up` pixels of it are over the baseline. */
export function wordsTile(letters: Letters, text: readonly string[], palette: Uint32Array): Tile & { up: number } {
  const { data } = letters;
  const boxes = text.map((letter) => letters.letters[letter]!).filter(([, , , , height]) => height > 0);
  const up = Math.max(0, ...boxes.map(([, , top]) => -top));
  const down = Math.max(0, ...boxes.map(([, , top, , height]) => top + height));
  const [width, height] = [widthOf(letters, text), up + down];
  // The larger value wins where two letters touch, so it is done before the colors.
  const values = new Uint8Array(width * height);
  let pen = letters.pad;
  for (const letter of text) {
    const [advance, left, top, wide, , start, bytes] = letters.letters[letter]!;
    const first = Math.round(pen) + left;
    let column = 0;
    let row = (up + top) * width + first;
    const put = (value: number) => {
      const x = first + column;
      if (x >= 0 && x < width && value > values[row + column]!) values[row + column] = value;
      column += 1;
      if (column === wide) {
        column = 0;
        row += width;
      }
    };
    for (let at = start; at < start + bytes; ) {
      const count = data[at]!;
      if (count < 128) {
        for (const end = at + count + 2; (at += 1) < end; ) put(data[at]!);
        continue;
      }
      const value = data[at + 1]!;
      if (value === 0) {
        // Nothing to draw: go to where the run ends.
        column += count - 125;
        while (column >= wide) {
          column -= wide;
          row += width;
        }
      } else {
        for (let left = count - 125; left > 0; left -= 1) put(value);
      }
      at += 2;
    }
    pen += advance;
  }
  const pixels = new Uint32Array(values.length).fill(palette[0]!);
  for (let at = 0; at < values.length; at += 1) {
    const value = values[at]!;
    if (value !== 0) pixels[at] = palette[value]!;
  }
  return { width, height, pixels, up };
}
