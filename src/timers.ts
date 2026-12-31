// The three timers of the plugin: what the shortcuts start, pause and reset,
// and what is kept for the next run. A timer counts the time that went by; each
// source takes it from its own duration, so two sources of one timer agree.
import { MINUTE, SECOND } from "./time.ts";

/** When a timer starts by itself. */
export type Start = "shown" | "once" | "manual";

export interface Timer {
  running: boolean;
  /** When it last started, in milliseconds since 1970. */
  since: number;
  /** What it counted before that. */
  counted: number;
  /** What the user added to the duration. */
  added: number;
}

/** What the timers are kept with between two runs of the plugin. */
export interface Store {
  load(key: string): string | null;
  store(key: string, value: string): unknown;
}

/** A timer nobody drew for this long is one that was off the screen. */
const AWAY = 3 * SECOND;
/** What is kept of the dates counted down to, for their bar. */
const DATES = 8;

/** How long `timer` has counted at `now`. */
export function counted(timer: Timer, now: number): number {
  // The clock of the computer may have been set back.
  return timer.counted + (timer.running ? Math.max(0, now - timer.since) : 0);
}

function isTimer(read: unknown): read is Timer {
  const timer = read as Timer;
  return (
    typeof timer === "object" &&
    timer !== null &&
    typeof timer.running === "boolean" &&
    [timer.since, timer.counted, timer.added].every((one) => Number.isFinite(one) && one >= 0)
  );
}

/** What `text` holds, or nothing when it is not JSON. */
function parsed(text: string | null): unknown {
  try {
    return text === null ? null : JSON.parse(text);
  } catch {
    return null;
  }
}

/** What is known of a timer while the plugin runs. */
interface Known {
  timer: Timer | null;
  /** When it was last drawn; nothing before the first time. */
  drawn: number | null;
  /** How the last source that drew it starts it, and its duration, 0 without. */
  start: Start;
  duration: number;
}

export class Timers {
  readonly #store: Store;
  readonly #known = new Map<string, Known>();
  #dates: [number, number][] | null = null;

  constructor(store: Store) {
    this.#store = store;
  }

  #of(name: string): Known {
    let known = this.#known.get(name);
    if (!known) {
      const kept = parsed(this.#store.load(`timer-${name}`));
      known = { timer: isTimer(kept) ? kept : null, drawn: null, start: "manual", duration: 0 };
      this.#known.set(name, known);
    }
    return known;
  }

  #keep(name: string, known: Known, timer: Timer): Timer {
    known.timer = timer;
    this.#store.store(`timer-${name}`, JSON.stringify(timer));
    return timer;
  }

  /**
   * The timer a source shows at `now`, started when its time has come.
   * `duration` is 0 for a stopwatch, which has no end.
   */
  shown(name: string, start: Start, duration: number, now: number): Timer {
    const known = this.#of(name);
    const first = known.drawn === null;
    const away = !first && now - known.drawn! > AWAY;
    known.drawn = now;
    known.start = start;
    known.duration = duration;
    const { timer } = known;
    // After a restart of the plugin a timer goes on, unless it was over.
    const over = timer !== null && duration > 0 && counted(timer, now) >= duration + timer.added;
    const again = start === "shown" && (away || (first && over));
    if (timer && !again) return timer;
    return this.#keep(name, known, { running: start !== "manual", since: now, counted: 0, added: 0 });
  }

  #isOver({ timer, duration }: Known, now: number): boolean {
    return timer !== null && duration > 0 && counted(timer, now) >= duration + timer.added;
  }

  /** Start it, or pause it. One that is over starts again. */
  toggle(name: string, now: number): void {
    const known = this.#of(name);
    const timer = known.timer ?? { running: false, since: now, counted: 0, added: 0 };
    if (this.#isOver(known, now)) {
      this.#keep(name, known, { running: true, since: now, counted: 0, added: 0 });
    } else {
      this.#keep(name, known, { ...timer, running: !timer.running, since: now, counted: counted(timer, now) });
    }
  }

  /** Back to the start. It goes on if it ran, unless a shortcut starts it. */
  reset(name: string, now: number): void {
    const known = this.#of(name);
    const running = known.start !== "manual" && (known.timer?.running ?? false);
    this.#keep(name, known, { running, since: now, counted: 0, added: 0 });
  }

  /** One more minute. One that is over has that minute left. */
  addMinute(name: string, now: number): void {
    const known = this.#of(name);
    const timer = known.timer;
    if (!timer || known.duration === 0) return;
    const over = Math.max(0, counted(timer, now) - known.duration - timer.added);
    this.#keep(name, known, { ...timer, added: timer.added + over + MINUTE });
  }

  /**
   * When the countdown to `target` was first shown, for its bar. `target` is
   * the date as the clock on the wall shows it: the same after the clocks change.
   */
  datedFrom(target: number, now: number): number {
    if (!this.#dates) {
      const kept = parsed(this.#store.load("dates"));
      const isPair = (one: unknown) => Array.isArray(one) && one.length === 2 && one.every(Number.isFinite);
      this.#dates = Array.isArray(kept) ? (kept.filter(isPair) as [number, number][]) : [];
    }
    const known = this.#dates.find(([date]) => date === target);
    if (known) return Math.min(known[1], now);
    this.#dates = [...this.#dates, [target, now] as [number, number]].slice(-DATES);
    this.#store.store("dates", JSON.stringify(this.#dates));
    return now;
  }
}
