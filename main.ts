// OR Countdown: a countdown, a stopwatch or a clock, as a source of a scene.
import { definePlugin, type DrawAsk, type Host } from "openrecord";
import { withActions, type OfferedAction } from "./src/adapter.ts";
import { readLetters, type Letters } from "./src/letters.ts";
import { Picture } from "./src/look.ts";
import { read, settings, TIMERS, type Wanted } from "./src/settings.ts";
import { Timers } from "./src/timers.ts";
import { view } from "./src/view.ts";

/** The pictures kept once more than this many bytes are: those on screen. */
const KEPT_BYTES = 48 * 1024 * 1024;
const ON_SCREEN = 5000;
/** The files of letters kept: a source uses 2 to 4. */
const KEPT_FILES = 4;

interface Source {
  given: string;
  wanted: Wanted;
  picture: Picture | null;
  drawn: number;
}

const sources = new Map<number, Source>();
const files = new Map<string, Letters>();
let kept: Timers | null = null;

const timersOf = (host: Host) =>
  (kept ??= new Timers({ load: (key) => host.load(key), store: (key, value) => host.store(key, value) }));

/** How many minutes the local time is ahead of UTC. */
const offsetAt = (moment: number) => -new Date(moment).getTimezoneOffset();

function lettersOf(host: Host, name: string): Letters {
  let letters = files.get(name);
  if (!letters) {
    letters = readLetters(host.readBytes(`assets/${name}.bin`));
    if (files.size >= KEPT_FILES) files.delete(files.keys().next().value!);
    files.set(name, letters);
  }
  return letters;
}

/** Let go of the pictures nobody looks at while there are too many. */
function tidy(now: number): void {
  let bytes = 0;
  for (const { picture } of sources.values()) bytes += picture?.bytes ?? 0;
  for (const source of sources.values()) {
    if (bytes <= KEPT_BYTES) return;
    if (!source.picture || now - source.drawn < ON_SCREEN) continue;
    bytes -= source.picture.bytes;
    source.picture = null;
  }
}

function draw(host: Host, ask: DrawAsk) {
  const now = Date.now();
  const given = JSON.stringify(ask.settings);
  let source = sources.get(ask.picture);
  if (source?.given !== given) {
    source = { given, wanted: read(ask.settings), picture: null, drawn: now };
    sources.set(ask.picture, source);
  }
  source.drawn = now;
  const shown = view(source.wanted, timersOf(host), now, offsetAt);
  let changed = false;
  if (source.picture?.holds(shown.widest)) {
    changed = source.picture.update(shown);
  } else {
    source.picture = new Picture(source.wanted.look, shown, (name) => lettersOf(host, name));
    changed = true;
    tidy(now);
  }
  if (!changed) {
    source.picture.prepare();
    return undefined;
  }
  const { width, height, rgba } = source.picture.canvas;
  return { width, height, rgba };
}

const DOES = {
  toggle: { en: "start or pause", fr: "démarrer ou mettre en pause" },
  reset: { en: "reset", fr: "remettre au début" },
  minute: { en: "one more minute", fr: "une minute de plus" },
};

const actions: OfferedAction[] = TIMERS.flatMap((timer) =>
  Object.entries(DOES).map(([does, { en, fr }]) => ({
    id: `${does}-${timer}`,
    label: { en: `Timer ${timer}: ${en}`, fr: `Minuteur ${timer} : ${fr}` },
  })),
);

function act(host: Host, id: string): void {
  const [does, timer] = id.split("-");
  const timers = timersOf(host);
  if (!timer) return;
  if (does === "toggle") timers.toggle(timer, Date.now());
  else if (does === "reset") timers.reset(timer, Date.now());
  else if (does === "minute") timers.addMinute(timer, Date.now());
}

export default definePlugin({
  settings,
  draw,
  pictureEnd: (_host, picture) => void sources.delete(picture),
  ...withActions(actions, act),
});
