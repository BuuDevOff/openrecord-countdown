// What a source shows at a moment, from its settings and the timers.
import type { Shown } from "./look.ts";
import type { Wanted } from "./settings.ts";
import { cellsOf, clockCells, HOUR, readUntil, SECOND, secondsLeft, targetOf, toLocal, type OffsetAt } from "./time.ts";
import { counted, type Timers } from "./timers.ts";

export function view(wanted: Wanted, timers: Timers, now: number, offsetAt: OffsetAt): Shown {
  const { title, message, day } = wanted;
  const plain = (cells: string[], left: number, widest = cells): Shown => ({ title, message, cells, widest, over: false, left });
  const countdown = (left: number, total: number): Shown => {
    const seconds = secondsLeft(left);
    return {
      title,
      message,
      cells: cellsOf(seconds, day),
      widest: cellsOf(Math.max(seconds, secondsLeft(total)), day),
      over: seconds === 0,
      // By whole seconds, as the figures: a bar moves with them.
      left: total > 0 ? Math.min(1, (seconds * SECOND) / total) : 0,
    };
  };

  switch (wanted.mode) {
    case "duration": {
      const timer = timers.shown(wanted.timer, wanted.start, wanted.duration, now);
      const total = wanted.duration + timer.added;
      return countdown(total - counted(timer, now), total);
    }
    case "until": {
      const until = readUntil(wanted.until);
      if (!until) return plain([..."--:--"], 0);
      const target = targetOf(until, now, offsetAt);
      const from = timers.datedFrom(toLocal(target, offsetAt), now);
      return countdown(target - now, target - from);
    }
    case "stopwatch": {
      const timer = timers.shown(wanted.timer, wanted.start, 0, now);
      const time = counted(timer, now);
      // Its bar goes round once a minute.
      return plain(cellsOf(time / SECOND, day), (Math.floor(time / SECOND) % 60) / 60);
    }
    default: {
      const local = toLocal(now, offsetAt);
      const cells = (time: number) => clockCells(time, wanted.mode === "clock-12", wanted.mode === "clock" ? 3 : 2);
      return plain(cells(local), (Math.floor(local / SECOND) % 60) / 60, cells(12 * HOUR));
    }
  }
}
