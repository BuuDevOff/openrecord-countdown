// How long the plugin's own work takes in Open Record's script engine, without
// the way of the picture through the pipe.
//
//     OR=<the or program> node tools/bench.mjs
import fs from "node:fs";
import path from "node:path";
import { pack, Run } from "../tests/host.mjs";

const root = path.join(import.meta.dirname, "..");
const into = path.join(root, "dist", "bench");
fs.rmSync(into, { recursive: true, force: true });
fs.mkdirSync(into, { recursive: true });
for (const name of ["src", "assets", "openrecord.d.ts"]) fs.cpSync(path.join(root, name), path.join(into, name), { recursive: true });
const manifest = JSON.parse(fs.readFileSync(path.join(root, "plugin.json"), "utf8"));
fs.writeFileSync(path.join(into, "plugin.json"), JSON.stringify({ ...manifest, version: 5, host_api: "0.1.3", capabilities: ["video-source"] }));
fs.writeFileSync(
  path.join(into, "main.ts"),
  `import { definePlugin } from "openrecord";
import { readLetters } from "./src/letters.ts";
import { Picture, type Look } from "./src/look.ts";
import { Timers } from "./src/timers.ts";
import { read as wantedOf } from "./src/settings.ts";
import { view } from "./src/view.ts";

const SECONDS = 600;
const time = (run: () => void) => { const start = Date.now(); run(); return Date.now() - start; };
const looks: Record<string, Partial<Look>> = {
  "medium, bar": {},
  "large, bar, glow": { size: "large", style: "glow" },
  "small, ring": { size: "small", progress: "ring" },
  "medium, ring": { progress: "ring" },
  "large, ring, glow": { size: "large", progress: "ring", style: "glow" },
  "large, bar, glow, long words": { size: "large", style: "glow" },
  "large, ring, glow, long words": { size: "large", progress: "ring", style: "glow" },
};
let step = 0;
export default definePlugin({
  // One look in each call, which has a second.
  draw(host) {
    const [name, look] = Object.entries(looks)[step] ?? [];
    step += 1;
    if (!name || !look) return "done";
    const wanted = wantedOf(name.includes("long") ? { minutes: "10", words: "own", title: "M".repeat(60), message: "M".repeat(60) } : { minutes: "10" });
    const kept = new Map<string, string>();
    const timers = new Timers({ load: (key) => kept.get(key) ?? null, store: (key, value) => kept.set(key, value) });
    const start = Date.now();
    const at = (second: number) => { timers.shown("1", "shown", 600_000, start + second * 1000 - 500); return view(wanted, timers, start + second * 1000, () => 60); };
    let picture!: Picture;
    const first = time(() => { picture = new Picture({ ...wanted.look, ...look }, at(0), (file) => readLetters(host.readBytes("assets/" + file + ".bin"))); });
    const figures = time(() => { for (let figure = 0; figure < 10; figure += 1) picture.prepare(); });
    const seconds = time(() => { for (let second = 1; second < SECONDS; second += 1) picture.update(at(second)); });
    const same = time(() => { for (let ask = 0; ask < 1000; ask += 1) picture.update(at(SECONDS - 1)); });
    // The message, drawn once at the end.
    const end = time(() => { picture.update({ ...at(SECONDS - 1), over: true }); });
    const { width, height } = picture.canvas;
    console.log(name + " (" + width + " x " + height + "): first " + first + " ms, the other figures " + figures + " ms once, a second "
      + (seconds / SECONDS).toFixed(2) + " ms, nothing new " + (same / 1000).toFixed(3) + " ms, the message " + end + " ms, " + (picture.bytes / 1e6).toFixed(1) + " MB kept");
    return undefined;
  },
});
`,
);
const run = await new Run(pack(into, path.join(into, "run")), path.join(into, "data")).ready();
for (let look = 0; look < 7; look += 1) await run.draw(1);
await run.stop();
console.log(run.said.join("\n"));
fs.rmSync(into, { recursive: true, force: true });
