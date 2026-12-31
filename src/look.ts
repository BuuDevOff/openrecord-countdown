// The picture of one source: where each part goes, and what of it is drawn
// again when the time changes.
import type { Color } from "./colors.ts";
import { pixel } from "./colors.ts";
import { cut, known, letterTile, paletteOf, widthOf, wordsTile, type Letters, type Tile } from "./letters.ts";
import { bar, Canvas, ring, rounded, type Gauge } from "./shapes.ts";

export type Style = "plain" | "shadow" | "outline" | "glow";
export type Size = "small" | "medium" | "large";
export type Progress = "none" | "bar" | "ring";

export interface Look {
  font: string;
  style: Style;
  size: Size;
  /** The letters, their outline or glow with the progress, and the panel. */
  color: Color;
  accent: Color;
  back: Color;
  progress: Progress;
}

/** What a source shows. */
export interface Shown {
  title: string;
  /** Takes the place of all the rest once the time is up; empty when there is none. */
  message: string;
  /** One cell for each figure, or a few small letters: see `cellsOf`. */
  cells: string[];
  /** The widest it gets: the picture keeps the size of it. */
  widest: string[];
  over: boolean;
  /** What is left of the time, from 0 to 1. */
  left: number;
}

/** Gives the letters of a file of `assets`. */
export type Read = (name: string) => Letters;

/** The sizes of the words, in pixels, the first one first if it fits. */
const TITLES: Record<Size, number[]> = { small: [30], medium: [60, 30], large: [90, 60, 30] };
const MESSAGES: Record<Size, number[]> = { small: [60, 30], medium: [90, 60, 30], large: [90, 60, 30] };
/** The largest picture Open Record takes is 3840 x 2160. */
const WIDEST = 3400;
const WIDEST_ROUND = 900;
const BLACK: Color = [0, 0, 0, 1];

interface Words {
  letters: Letters;
  text: string[];
  width: number;
}

interface Placed {
  tile: Tile;
  x: number;
  y: number;
}

const isFigure = (cell: string) => cell.length === 1;

export class Picture {
  readonly canvas: Canvas;
  readonly #letters: Letters;
  readonly #small: Letters;
  readonly #palette: Uint32Array;
  readonly #smallPalette: Uint32Array;
  readonly #tiles = new Map<string, Tile & { up: number }>();
  readonly #panel: Color;
  readonly #gauge: Gauge | null;
  /** The title, and the message once it was needed. */
  readonly #title: Placed | null = null;
  readonly #placeMessage: (() => Placed) | null = null;
  #message: Placed | null = null;
  /** Where the figures go: their middle, their top and the room they have. */
  readonly #middle: number;
  readonly #top: number;
  readonly #room: number;
  #cells: string[] = [];
  #step = -1;
  #over = false;
  /** The pixel behind the letters. */
  readonly #inside: number;

  constructor(look: Look, shown: Shown, read: Read) {
    const drawnStyle = look.style === "plain" ? "shadow" : look.style;
    const effect = { plain: null, shadow: BLACK, outline: look.accent, glow: look.accent }[look.style];
    const palette = (letters: Letters) => paletteOf(letters, look.color, effect, this.#panel);
    const words = (text: string, sizes: number[], most: number, room: number): Words | null => {
      const wanted = text.trim();
      if (!wanted) return null;
      for (const size of sizes) {
        const letters = read(`words-${look.font}-${drawnStyle}-${size}`);
        const line = known(letters, wanted);
        const width = widthOf(letters, line);
        if (width <= most) return { letters, text: line, width };
        if (size !== sizes.at(-1)) continue;
        const kept = cut(letters, line, room);
        return { letters, text: kept, width: widthOf(letters, kept) };
      }
      return null;
    };

    this.#panel = look.back;
    this.#inside = pixel(look.back);
    this.#letters = read(`figures-${look.font}-${drawnStyle}-${look.size}`);
    this.#small = read(`words-${look.font}-${drawnStyle}-${TITLES[look.size][0]}`);
    this.#palette = palette(this.#letters);
    this.#smallPalette = palette(this.#small);
    const { cap, pad } = this.#letters;
    const round = look.progress === "ring";
    this.#room = this.#wide(shown.widest);
    const most = this.#room * (round ? 1.05 : 1.35);
    const room = round ? WIDEST_ROUND : WIDEST;
    const title = words(shown.title, TITLES[look.size], most, room);
    const message = words(shown.message, MESSAGES[look.size], most, room);

    const hasPanel = look.back[3] > 0;
    const margin = hasPanel ? Math.round(cap * 0.32) : 0;
    // The title, a space and the figures, one block; the figures' effect may
    // go over the space, never over the title.
    const titleTile = title && wordsTile(title.letters, title.text, palette(title.letters));
    const titleUp = title && titleTile ? Math.max(titleTile.up, title.letters.cap + title.letters.pad) : 0;
    const titleDown = title && titleTile ? Math.max(titleTile.height - titleTile.up, title.letters.pad) : 0;
    const titleHeight = titleUp + titleDown;
    const space = title ? Math.max(pad, Math.round(cap * 0.2)) : 0;
    const block = titleHeight + space + cap;
    const wide = Math.max(this.#room, title?.width ?? 0, message?.width ?? 0);
    const empty: Color = [look.color[0], look.color[1], look.color[2], look.color[3] * 0.22];

    let top = 0;
    if (round) {
      // The circle that holds the corners of the block and of the message.
      const corner = (width: number, from: number, to: number) => Math.hypot(width / 2, Math.max(Math.abs(from), Math.abs(to)));
      const start = -block / 2;
      const thick = Math.max(6, Math.round(cap * 0.12));
      const inner = Math.round(
        Math.max(
          corner(title?.width ?? 0, start, start + titleHeight),
          corner(this.#room, block / 2 - cap, block / 2),
          corner(message?.width ?? 0, -cap / 2, cap / 2),
        ) +
          cap * 0.14,
      );
      const edge = hasPanel ? Math.round(cap * 0.16) : 1;
      const side = 2 * (inner + thick + edge);
      this.canvas = new Canvas(side, side, pixel(clear(look.back)));
      if (hasPanel) this.canvas.put(rounded(side, side, side / 2, look.back, clear(look.back)), 0, 0);
      this.#middle = side / 2;
      top = Math.round(side / 2 + start);
      this.#gauge = ring(side, inner, inner + thick, look.accent, empty, look.back);
    } else {
      const thick = Math.max(6, Math.round(cap * 0.09));
      const under = look.progress === "bar" ? Math.max(pad, Math.round(cap * 0.22)) : 0;
      // Without a title the effect of the figures needs the room over them.
      top = title ? margin : Math.max(margin, pad);
      const end = top + block + (look.progress === "bar" ? under + thick + Math.max(margin, 2) : Math.max(margin, pad));
      const width = Math.ceil(wide) + 2 * margin;
      this.canvas = new Canvas(width, end, pixel(clear(look.back)));
      const radius = Math.min(end / 2, Math.round(cap * 0.3));
      if (hasPanel) this.canvas.put(rounded(width, end, radius, look.back, clear(look.back)), 0, 0);
      this.#middle = width / 2;
      // Without a panel nothing shows how wide the picture is: the figures do.
      const barWidth = Math.round(hasPanel ? wide : this.#room);
      this.#gauge =
        look.progress === "bar"
          ? bar(Math.round((width - barWidth) / 2), top + block + under, barWidth, thick, look.accent, empty, look.back)
          : null;
    }
    this.#top = top + titleHeight + space - pad;
    const middle = this.#middle;
    if (title && titleTile) {
      this.#title = { tile: titleTile, x: Math.round(middle - title.width / 2), y: top + titleUp - titleTile.up };
    }
    if (message) {
      const { letters } = message;
      const baseline = Math.round(top + block / 2 + letters.cap / 2);
      this.#placeMessage = () => {
        const tile = wordsTile(letters, message.text, palette(letters));
        return { tile, x: Math.round(middle - message.width / 2), y: baseline - tile.up };
      };
    }
    this.update(shown);
  }

  /** How many bytes it keeps, about. */
  get bytes(): number {
    let sum = this.canvas.rgba.length;
    for (const tile of this.#tiles.values()) sum += tile.pixels.byteLength;
    return sum;
  }

  /** Make one figure ready that was not shown yet: the time to when nothing else is drawn. */
  prepare(): void {
    if (this.#over || this.#tiles.size > 12) return;
    const missing = [..."0123456789"].find((figure) => !this.#tiles.has(figure));
    if (missing) this.#tile(missing);
  }

  #width(cell: string): number {
    if (isFigure(cell)) return this.#letters.letters[cell]![0];
    return widthOf(this.#small, known(this.#small, cell)) - 2 * this.#small.pad;
  }

  #wide(cells: string[]): number {
    return cells.reduce((sum, cell) => sum + this.#width(cell), 0);
  }

  #tile(cell: string): Tile & { up: number } {
    let tile = this.#tiles.get(cell);
    if (!tile) {
      tile = isFigure(cell)
        ? { ...letterTile(this.#letters, cell, this.#palette), up: this.#letters.pad + this.#letters.cap }
        : wordsTile(this.#small, known(this.#small, cell), this.#smallPalette);
      this.#tiles.set(cell, tile);
    }
    return tile;
  }

  /** Whether the picture is large enough for `widest`. */
  holds(widest: string[]): boolean {
    return this.#wide(widest) <= this.#room;
  }

  /** Draw what changed, and say whether something did. */
  update(shown: Shown): boolean {
    const over = shown.over && this.#placeMessage !== null;
    if (over !== this.#over || (!over && this.#cells.length === 0)) return this.#start(shown, over);
    const moved = this.#showLeft(shown.left);
    return (!over && this.#showCells(shown.cells)) || moved;
  }

  /** All the letters again: at first, and when the message comes or goes. */
  #start(shown: Shown, over: boolean): boolean {
    if (this.#cells.length > 0) this.#clearFigures();
    this.#clear(this.#over ? this.#message : this.#title);
    this.#over = over;
    this.#cells = [];
    if (over) this.#message ??= this.#placeMessage!();
    const words = over ? this.#message : this.#title;
    if (words) this.canvas.put(words.tile, words.x, words.y);
    if (!over) this.#showCells(shown.cells);
    this.#showLeft(shown.left);
    return true;
  }

  #clear(words: Placed | null): void {
    if (!words) return;
    const x = Math.max(0, words.x);
    const y = Math.max(0, words.y);
    const right = Math.min(this.canvas.width, words.x + words.tile.width);
    const bottom = Math.min(this.canvas.height, words.y + words.tile.height);
    this.canvas.fill(x, y, right - x, bottom - y, this.#inside);
  }

  #clearFigures(): void {
    const { cap, pad } = this.#letters;
    const width = Math.min(Math.ceil(this.#room) + 2, this.canvas.width);
    const x = Math.round((this.canvas.width - width) / 2);
    this.canvas.fill(x, this.#top, width, cap + 2 * pad, this.#inside);
  }

  /** The figures that changed; all of them when there are more or fewer. */
  #showCells(cells: string[]): boolean {
    const same = cells.length === this.#cells.length && cells.every((cell, at) => this.#width(cell) === this.#width(this.#cells[at]!));
    if (!same && this.#cells.length > 0) this.#clearFigures();
    let changed = false;
    let pen = this.#middle - this.#wide(cells) / 2;
    const baseline = this.#top + this.#letters.pad + this.#letters.cap;
    cells.forEach((cell, at) => {
      if (!same || cell !== this.#cells[at]) {
        const tile = this.#tile(cell);
        this.canvas.put(tile, Math.round(pen) - (isFigure(cell) ? 0 : this.#small.pad), baseline - tile.up);
        changed = true;
      }
      pen += this.#width(cell);
    });
    this.#cells = cells;
    return changed;
  }

  #showLeft(left: number): boolean {
    if (!this.#gauge) return false;
    const step = Math.round(Math.max(0, Math.min(1, left)) * this.#gauge.steps);
    if (step === this.#step) return false;
    this.#gauge.show(this.canvas, step);
    this.#step = step;
    return true;
  }
}

/** A color one does not see, near the one it is. */
const clear = ([red, green, blue]: Color): Color => [red, green, blue, 0];
