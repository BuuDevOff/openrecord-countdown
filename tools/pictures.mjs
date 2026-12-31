// The pictures of the listing: what the packed plugin draws in Open Record's
// own script engine, put side by side by tools/pictures.py.
//
//     OR=<the or program> node tools/pictures.mjs
//     python tools/pictures.py
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { pack, Run } from "../tests/host.mjs";

const root = path.join(import.meta.dirname, "..");
const into = path.join(root, "dist", "pictures");

function png(width, height, rgba) {
  const rows = Buffer.alloc(height * (width * 4 + 1));
  for (let y = 0; y < height; y += 1) rgba.copy(rows, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  const part = (name, data) => {
    const named = Buffer.concat([Buffer.from(name), data]);
    const whole = Buffer.alloc(named.length + 8);
    whole.writeUInt32BE(data.length);
    named.copy(whole, 4);
    whole.writeUInt32BE(zlib.crc32(named), named.length + 4);
    return whole;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width);
  head.writeUInt32BE(height, 4);
  head.set([8, 6], 8);
  const start = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([start, part("IHDR", head), part("IDAT", zlib.deflateSync(rows)), part("IEND", Buffer.alloc(0))]);
}

/** Each picture: its settings, and the seconds its timer has counted. */
const PICTURES = {
  starting: [{ size: "large", progress: "ring", style: "glow", minutes: "5" }, 107],
  break: [{ words: "break", font: "condensed", minutes: "10", accent: "#22d3eeff", back: "#06202acc" }, 218],
  ending: [{ words: "ending", font: "casual", style: "outline", minutes: "2", accent: "#f43f5eff", back: "#00000000" }, 41],
  message: [{ minutes: "0", seconds: "0", style: "glow" }, 1],
  stopwatch: [{ mode: "stopwatch", font: "light", progress: "ring", words: "own", title: "Speedrun", accent: "#f59e0bff", size: "medium" }, 2537],
  strong: [{ words: "own", minutes: "15" }, 200],
  light: [{ words: "own", minutes: "15", font: "light" }, 200],
  condensed: [{ words: "own", minutes: "15", font: "condensed" }, 200],
  casual: [{ words: "own", minutes: "15", font: "casual" }, 200],
  plain: [{ words: "own", minutes: "15", back: "#00000000", progress: "none" }, 200],
  shadow: [{ words: "own", minutes: "15", back: "#00000000", progress: "none", style: "shadow" }, 200],
  outline: [{ words: "own", minutes: "15", back: "#00000000", progress: "none", style: "outline" }, 200],
  glow: [{ words: "own", minutes: "15", back: "#00000000", progress: "none", style: "glow" }, 200],
  hours: [{ words: "starting-fr", minutes: "720", font: "condensed", size: "small", accent: "#22c55eff" }, 11000],
};

fs.rmSync(into, { recursive: true, force: true });
fs.mkdirSync(into, { recursive: true });
const folder = pack(root, path.join(root, "dist", "try"));
for (const [name, [settings, counted]] of Object.entries(PICTURES)) {
  const data = path.join(root, "dist", "try", name);
  fs.mkdirSync(path.join(data, "store"), { recursive: true });
  // A timer that was paused after that long.
  const timer = { running: false, since: 0, counted: counted * 1000, added: 0 };
  fs.writeFileSync(path.join(data, "store", "timer-1"), JSON.stringify(timer));
  const run = await new Run(folder, data).ready();
  run.set(1, { start: "manual", ...settings });
  const { width, height, rgba } = await run.draw(1);
  fs.writeFileSync(path.join(into, `${name}.png`), png(width, height, Buffer.from(rgba)));
  await run.stop();
}
