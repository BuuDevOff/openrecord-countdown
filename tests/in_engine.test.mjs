// The packed plugin in Open Record's own script engine: what it offers, when it
// draws, what it keeps, and how long it takes. Needs the `or` program, named by
// OR, of a version with host API 0.1.4.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { pack, Run } from "./host.mjs";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "or-countdown-"));
const started = [];
after(async () => {
  // A test that failed left its plugin running.
  for (const run of started) run.process.kill();
  await Promise.all(started.map((run) => run.ended));
  fs.rmSync(root, { recursive: true, force: true });
});
const folder = pack(path.join(import.meta.dirname, ".."), path.join(root, "pack"));
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
let runs = 0;
const start = (data = `data-${(runs += 1)}`) => {
  const run = new Run(folder, path.join(root, data));
  started.push(run);
  return run.ready();
};

/** Ask as a scene does, 60 times a second, for `ms`, and return the pictures. */
async function watch(run, picture, ms, each = () => {}) {
  const drawn = [];
  for (const end = performance.now() + ms; performance.now() < end; await wait(16)) {
    const answer = await run.draw(picture);
    each(answer);
    if (answer.type === "video-frame") drawn.push(Buffer.from(answer.rgba));
  }
  return drawn;
}

test("the settings and the actions are taken", async () => {
  const run = await start();
  assert.equal(run.settings.length, 16);
  assert.equal(run.actions.length, 9);
  for (const { label } of [...run.settings, ...run.actions]) assert.ok(label.en && label.fr);
  assert.deepEqual(run.said, []);
  await run.stop();
});

test("a picture comes once a second and nothing between", async () => {
  const run = await start();
  run.set(1, {});
  assert.equal((await run.draw(1)).type, "video-frame");
  let asked = 0;
  const drawn = await watch(run, 1, 4000, () => (asked += 1));
  assert.ok(asked > 60, `${asked}`);
  assert.ok(drawn.length >= 3 && drawn.length <= 5, `${drawn.length} pictures for ${asked} asked`);
  for (let at = 1; at < drawn.length; at += 1) assert.ok(!drawn[at].equals(drawn[at - 1]));
  await run.stop();
});

test("a pause stops the pictures and lasts over a restart", async () => {
  const run = await start("paused");
  run.set(1, { progress: "none" });
  await run.draw(1);
  await watch(run, 1, 1500);
  run.action("toggle-1");
  await run.draw(1);
  assert.equal((await watch(run, 1, 1500)).length, 0);
  const kept = fs.readFileSync(path.join(root, "paused/store/timer-1"), "utf8");
  await run.stop();

  const again = await start("paused");
  again.set(4, { progress: "none" });
  await again.draw(4);
  assert.equal((await watch(again, 4, 1200)).length, 0);
  assert.equal(fs.readFileSync(path.join(root, "paused/store/timer-1"), "utf8"), kept);
  again.action("toggle-1");
  assert.ok((await watch(again, 4, 1500)).length >= 1);
  await again.stop();
});

test("the message comes at the end, and a reset goes back", async () => {
  const run = await start();
  run.set(1, { minutes: "0", seconds: "1" });
  const first = Buffer.from((await run.draw(1)).rgba);
  const drawn = await watch(run, 1, 1500);
  assert.equal(drawn.length, 1);
  assert.equal((await watch(run, 1, 500)).length, 0);
  run.action("reset-1");
  const [back] = await watch(run, 1, 200);
  assert.ok(back.equals(first), "nothing of the message is left");
  await run.stop();
});

test("settings that change on a source are drawn at once, and its time goes on", async () => {
  const run = await start();
  run.set(1, { start: "manual" });
  const before = await run.draw(1);
  assert.equal((await run.draw(1)).type, "no-frame");
  run.set(1, { start: "manual", size: "small", color: "#ff0000" });
  const after = await run.draw(1);
  assert.equal(after.type, "video-frame");
  assert.ok(after.width < before.width);
  const red = after.rgba.filter((_, at) => at % 4 === 0 && after.rgba[at] === 255 && after.rgba[at + 1] === 0).length;
  assert.ok(red > 500, `${red} red pixels`);
  assert.equal((await run.draw(1)).type, "no-frame");
  await run.stop();
});

test("every look can be drawn, whatever the texts are", async () => {
  const run = await start();
  const values = (key) => run.settings.find((one) => one.key === key).options.map(({ value }) => value);
  let picture = 0;
  const looks = [];
  for (const font of values("font")) {
    for (const style of values("style")) {
      for (const size of values("size")) looks.push({ font, style, size, progress: values("progress")[looks.length % 3] });
    }
  }
  for (const mode of values("mode")) looks.push({ mode });
  for (const words of values("words")) looks.push({ words, minutes: "0", seconds: "0" });
  const odd = ["", " ", "日本 🎉 \u0301", "é".repeat(60), "W".repeat(60), "\\ \" ' <b>", "constructor", "__proto__"];
  for (const size of values("size")) {
    for (const progress of values("progress")) {
      for (const text of odd) {
        looks.push({ words: "own", title: text, message: text, until: text, size, progress, minutes: "0", seconds: "0" });
      }
    }
  }
  for (const until of [...odd, "2020-01-01", "9999-12-31 23:59", "20:30"]) looks.push({ mode: "until", until });
  for (const wrong of ["", "x", "-5", "1e99", "NaN"]) looks.push({ minutes: wrong, seconds: wrong, color: wrong, accent: wrong, back: wrong, mode: wrong, size: wrong });
  let slowest = 0;
  for (const look of looks) {
    picture += 1;
    run.set(picture, look);
    const { type, width, height, rgba, ms } = await run.draw(picture);
    assert.equal(type, "video-frame", JSON.stringify(look));
    assert.ok(width <= 3840 && height <= 2160 && rgba.length === width * height * 4);
    slowest = Math.max(slowest, ms);
    run.endPicture(picture);
  }
  console.log(`${looks.length} looks, the slowest first picture ${slowest.toFixed(0)} ms, with its way through the pipe`);
  await run.stop();
});

test("many sources at once stay within the memory of the plugin", async () => {
  const run = await start();
  for (let picture = 1; picture <= 16; picture += 1) {
    run.set(picture, { size: "large", style: "glow", progress: "ring", accent: `#${String(100000 + picture)}ff` });
    await run.draw(picture);
  }
  for (let round = 0; round < 6; round += 1) {
    for (let picture = 1; picture <= 16; picture += 1) await run.draw(picture);
  }
  await run.stop();
  assert.deepEqual(run.said, []);
});
