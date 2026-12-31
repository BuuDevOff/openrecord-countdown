// What is drawn beside the letters: the panel, the bar and the ring.
import { mixed, pixel, type Color } from "./colors.ts";
import type { Tile } from "./letters.ts";

/** The picture that is kept, and changed where something changed. */
export class Canvas {
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint32Array;
  readonly rgba: Uint8Array;

  constructor(width: number, height: number, back: number) {
    this.width = width;
    this.height = height;
    this.pixels = new Uint32Array(width * height).fill(back);
    this.rgba = new Uint8Array(this.pixels.buffer);
  }

  /** Copy a tile, which has the background in it. What is outside is left out. */
  put({ width, height, pixels }: Tile, x: number, y: number): void {
    const left = Math.max(0, -x);
    const right = Math.min(width, this.width - x);
    if (right <= left) return;
    for (let row = Math.max(0, -y); row < Math.min(height, this.height - y); row += 1) {
      this.pixels.set(pixels.subarray(row * width + left, row * width + right), (y + row) * this.width + x + left);
    }
  }

  fill(x: number, y: number, width: number, height: number, color: number): void {
    for (let row = y; row < y + height; row += 1) {
      this.pixels.fill(color, row * this.width + x, row * this.width + x + width);
    }
  }
}

/** A rectangle with round corners, over what `back` is. A disc when `radius` is half of both sides. */
export function rounded(width: number, height: number, radius: number, color: Color, back: Color): Tile {
  const levels = Array.from({ length: 17 }, (_, level) => pixel(mixed(back, [[color, level / 16]])));
  const tile = new Canvas(width, height, levels[16]!);
  const half = Math.ceil(width / 2);
  for (let row = 0; row < Math.min(Math.ceil(radius), height); row += 1) {
    const y = radius - row - 0.5;
    // Only the pixels the circle crosses are worked out: none before `from`
    // is covered, and all are from `to` on.
    const across = (reach: number) => Math.sqrt(Math.max(0, reach * reach - y * y));
    const from = Math.min(half, Math.max(0, Math.floor(radius - across(radius + 1)) - 1));
    const to = Math.min(half, Math.ceil(radius - across(radius - 1)) + 1);
    for (const line of [row, height - 1 - row]) {
      tile.pixels.fill(levels[0]!, line * width, line * width + from);
      tile.pixels.fill(levels[0]!, (line + 1) * width - from, (line + 1) * width);
    }
    for (let x = from; x < to; x += 1) {
      const covered = Math.max(0, Math.min(1, radius - Math.hypot(radius - x - 0.5, y) + 0.5));
      const value = levels[Math.round(covered * 16)]!;
      for (const line of [row, height - 1 - row]) {
        tile.pixels[line * width + x] = value;
        tile.pixels[(line + 1) * width - 1 - x] = value;
      }
    }
  }
  return { width, height, pixels: tile.pixels };
}

/** How far a countdown is, drawn again where it changed. */
export interface Gauge {
  /** How many steps it has: a change smaller than one is not seen. */
  readonly steps: number;
  /** Show `step` of them. */
  show(canvas: Canvas, step: number): void;
}

export function bar(x: number, y: number, width: number, height: number, full: Color, empty: Color, back: Color): Gauge {
  const [on, off] = [full, empty].map((color) => rounded(width, height, height / 2, color, back)) as [Tile, Tile];
  let shown = -1;
  return {
    steps: width,
    show(canvas, step) {
      if (shown < 0) canvas.put(off, x, y);
      const [from, to] = shown < 0 ? [0, step] : [Math.min(shown, step), Math.max(shown, step)];
      const tile = step > shown ? on : off;
      for (let row = 0; row < height; row += 1) {
        const line = row * width;
        canvas.pixels.set(tile.pixels.subarray(line + from, line + to), (y + row) * canvas.width + x + from);
      }
      shown = step;
    },
  };
}

/** A quarter of a ring, its pixels in the order the hand of a clock meets them. */
interface Quarter {
  /**
   * Twice how far each is from the center in a picture, in pixels one after the
   * other, and the same once turned a quarter. Two more quarters are their opposites.
   */
  here: Int32Array;
  turned: Int32Array;
  /** How much of it the ring covers, 0 to 16. */
  covered: Uint8Array;
}

/**
 * Sorted once: afterwards a second changes a few pixels at the end of the arc.
 * The center is where four pixels meet, so one quarter turned makes the others.
 */
function quarterOf(side: number, inner: number, outer: number): Quarter {
  const most = Math.ceil((Math.PI / 4) * ((outer + 2) ** 2 - Math.max(0, inner - 2) ** 2)) + 8 * Math.ceil(outer);
  const [here, turned] = [new Int32Array(most), new Int32Array(most)];
  const [covered, slotOf] = [new Uint8Array(most), new Uint16Array(most)];
  const slots = new Uint32Array(1026);
  let count = 0;
  for (let y = 0; y < outer + 1; y += 1) {
    const up = y + 0.5;
    const reach = Math.sqrt(Math.max(0, (outer + 1) ** 2 - up * up));
    const hole = Math.sqrt(Math.max(0, (inner - 1) ** 2 - up * up));
    for (let x = Math.max(0, Math.floor(hole) - 1); x < reach; x += 1) {
      const across = x + 0.5;
      const distance = Math.sqrt(across * across + up * up);
      const share = Math.min(1, distance - inner + 0.5, outer - distance + 0.5);
      if (share <= 0) continue;
      // The angle from the top, near enough to sort by.
      const slot = Math.floor((Math.atan2(across, up) / (Math.PI / 2)) * 1024);
      const [right, over] = [2 * x + 1, 2 * y + 1];
      here[count] = right - over * side;
      turned[count] = right * side + over;
      covered[count] = Math.round(share * 16);
      slotOf[count] = slot;
      slots[slot + 1]! += 1;
      count += 1;
    }
  }
  for (let slot = 1; slot < slots.length; slot += 1) slots[slot]! += slots[slot - 1]!;
  const sorted = { here: new Int32Array(count), turned: new Int32Array(count), covered: new Uint8Array(count) };
  for (let at = 0; at < count; at += 1) {
    const to = slots[slotOf[at]!]!++;
    sorted.here[to] = here[at]!;
    sorted.turned[to] = turned[at]!;
    sorted.covered[to] = covered[at]!;
  }
  return sorted;
}

/** A ring around the middle of a canvas of `side` pixels, an even number. */
export function ring(side: number, inner: number, outer: number, full: Color, empty: Color, back: Color): Gauge {
  const { here, turned, covered } = quarterOf(side, inner, outer);
  const quarter = covered.length;
  const levels = [empty, full].map((color) =>
    Uint32Array.from({ length: 17 }, (_, level) => pixel(mixed(back, [[color, level / 16]]))),
  ) as [Uint32Array, Uint32Array];
  let shown = -1;
  return {
    steps: 4 * quarter,
    show({ pixels }, step) {
      const paint = (from: number, to: number, colors: Uint32Array) => {
        for (let turn = Math.floor(from / quarter); turn * quarter < to; turn += 1) {
          const places = turn % 2 === 0 ? here : turned;
          const way = turn < 2 ? 1 : -1;
          const center = side * side - 1;
          const start = turn * quarter;
          for (let at = Math.max(0, from - start), end = Math.min(quarter, to - start); at < end; at += 1) {
            pixels[(center + way * places[at]!) >> 1] = colors[covered[at]!]!;
          }
        }
      };
      if (shown < 0) {
        paint(0, step, levels[1]);
        paint(step, 4 * quarter, levels[0]);
      } else if (step > shown) paint(shown, step, levels[1]);
      else paint(step, shown, levels[0]);
      shown = step;
    },
  };
}
