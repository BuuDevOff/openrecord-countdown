import assert from "node:assert/strict";
import { test } from "node:test";
import { counted, Timers, type Start } from "../src/timers.ts";

const START = Date.UTC(2027, 0, 10, 12);
const SECOND = 1000;
const MINUTE = 60 * SECOND;

/** What is kept on the disk, and how often it was written. */
class Disk {
  kept = new Map<string, string>();
  writes = 0;
  load = (key: string) => this.kept.get(key) ?? null;
  store = (key: string, value: string) => {
    this.writes += 1;
    this.kept.set(key, value);
  };
}

/** What timer 1 shows at `at`, for a source of `minutes`. */
function shows(timers: Timers, at: number, start: Start = "shown", minutes = 5): number {
  return counted(timers.shown("1", start, minutes * MINUTE, START + at), START + at);
}

/** Drawn at each second from `from` to `to`, as a scene does. */
function watch(timers: Timers, from: number, to: number, start: Start = "shown", minutes = 5): number {
  let last = 0;
  for (let at = from; at <= to; at += SECOND) last = shows(timers, at, start, minutes);
  return last;
}

test("a timer is written when it changes and not as it runs", () => {
  const disk = new Disk();
  assert.equal(watch(new Timers(disk), 0, 60 * SECOND), 60 * SECOND);
  assert.equal(disk.writes, 1);
});

test("a pause lasts over a restart", () => {
  const disk = new Disk();
  const first = new Timers(disk);
  watch(first, 0, 90 * SECOND);
  first.toggle("1", START + 90 * SECOND);
  assert.equal(watch(first, 90 * SECOND, 100 * SECOND), 90 * SECOND);

  // An hour later, in another run.
  const second = new Timers(disk);
  assert.equal(watch(second, 60 * MINUTE, 61 * MINUTE), 90 * SECOND);
  second.toggle("1", START + 61 * MINUTE);
  assert.equal(watch(second, 61 * MINUTE, 62 * MINUTE), 150 * SECOND);
});

test("a timer that runs goes on over a restart, and starts again once it was over", () => {
  const disk = new Disk();
  watch(new Timers(disk), 0, 10 * SECOND);
  assert.equal(shows(new Timers(disk), 2 * MINUTE), 2 * MINUTE);
  assert.equal(shows(new Timers(disk), 24 * 60 * MINUTE), 0);
  // One that starts once does not.
  watch(new Timers(disk), 0, 10 * SECOND, "once");
  assert.ok(shows(new Timers(disk), 48 * 60 * MINUTE, "once") > 5 * MINUTE);
});

test("a stopwatch that runs goes on over a restart", () => {
  const disk = new Disk();
  watch(new Timers(disk), 0, 10 * SECOND, "shown", 0);
  assert.equal(shows(new Timers(disk), 24 * 60 * MINUTE, "shown", 0), 24 * 60 * MINUTE);
});

test("each way to start", () => {
  const shown = new Timers(new Disk());
  watch(shown, 0, 20 * SECOND);
  assert.equal(shows(shown, 60 * SECOND), 0, "back on screen after a while: from the start");

  const once = new Timers(new Disk());
  watch(once, 0, 20 * SECOND, "once");
  assert.equal(shows(once, 60 * SECOND, "once"), 60 * SECOND);

  const manual = new Timers(new Disk());
  assert.equal(watch(manual, 0, 20 * SECOND, "manual"), 0);
  manual.toggle("1", START + 20 * SECOND);
  assert.equal(watch(manual, 20 * SECOND, 30 * SECOND, "manual"), 10 * SECOND);
  manual.reset("1", START + 30 * SECOND);
  assert.equal(watch(manual, 30 * SECOND, 40 * SECOND, "manual"), 0, "it waits for its shortcut again");
});

test("a reset goes back to the start, running or paused as it was", () => {
  const timers = new Timers(new Disk());
  watch(timers, 0, 20 * SECOND);
  timers.reset("1", START + 20 * SECOND);
  assert.equal(watch(timers, 20 * SECOND, 25 * SECOND), 5 * SECOND);
  timers.toggle("1", START + 25 * SECOND);
  timers.reset("1", START + 26 * SECOND);
  assert.equal(watch(timers, 26 * SECOND, 30 * SECOND), 0);
});

test("a timer that is over starts again, or gets a minute", () => {
  const timers = new Timers(new Disk());
  watch(timers, 0, 6 * MINUTE);
  timers.toggle("1", START + 6 * MINUTE);
  assert.equal(shows(timers, 6 * MINUTE + SECOND), SECOND);

  watch(timers, 6 * MINUTE + SECOND, 13 * MINUTE);
  timers.addMinute("1", START + 13 * MINUTE);
  const timer = timers.shown("1", "shown", 5 * MINUTE, START + 13 * MINUTE);
  assert.equal(5 * MINUTE + timer.added - counted(timer, START + 13 * MINUTE), MINUTE);
});

test("two sources of one timer agree, and the timers are apart", () => {
  const timers = new Timers(new Disk());
  timers.shown("1", "manual", 5 * MINUTE, START);
  timers.shown("1", "manual", 10 * MINUTE, START);
  timers.shown("2", "manual", 5 * MINUTE, START);
  timers.toggle("1", START);
  const at = START + 2 * SECOND;
  for (const [name, minutes, wanted] of [["1", 5, 2 * SECOND], ["1", 10, 2 * SECOND], ["2", 5, 0]] as const) {
    assert.equal(counted(timers.shown(name, "manual", minutes * MINUTE, at), at), wanted);
  }
});

test("a clock set back, and what is not ours on the disk, break nothing", () => {
  const timers = new Timers(new Disk());
  shows(timers, 0);
  assert.equal(shows(timers, -30 * MINUTE), 0);

  for (const text of ["", "nonsense", "null", "[]", '{"running":true}', '{"running":true,"since":null,"counted":0,"added":0}']) {
    const disk = new Disk();
    disk.kept.set("timer-1", text);
    disk.kept.set("dates", text);
    const read = new Timers(disk);
    assert.equal(shows(read, 0), 0, text);
    assert.equal(read.datedFrom(1, START), START, text);
  }
});

test("a date remembers when it was first shown", () => {
  const disk = new Disk();
  const timers = new Timers(disk);
  assert.equal(timers.datedFrom(7, START), START);
  assert.equal(timers.datedFrom(7, START + MINUTE), START);
  assert.equal(new Timers(disk).datedFrom(7, START + MINUTE), START);
  // No more than a few are kept.
  for (let date = 10; date < 30; date += 1) timers.datedFrom(date, START);
  assert.equal(JSON.parse(disk.kept.get("dates")!).length, 8);
});
