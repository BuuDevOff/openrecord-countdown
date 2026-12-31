// The calendar and the way a time is written. Nothing here reads the clock:
// `now` is in milliseconds since 1970 in UTC, and `offsetAt` tells how many
// minutes the local time is ahead of UTC at a moment.

export type OffsetAt = (moment: number) => number;

export const SECOND = 1000;
export const MINUTE = 60 * SECOND;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** What the user wrote: a time of day, or a date and a time. */
export type Until =
  | { kind: "day"; time: number }
  /** `local` is the date and the time as if they were in UTC. */
  | { kind: "date"; local: number };

function timeOfDay(text: string): number | null {
  const read = /^(\d{1,2})(?:\s*[:h]\s*(\d{2})?(?::(\d{2}))?)?\s*([ap])?\.?(?:m\.?)?$/i.exec(text);
  if (!read) return null;
  let hour = Number(read[1]);
  const minute = Number(read[2] ?? 0);
  const second = Number(read[3] ?? 0);
  const half = read[4]?.toLowerCase();
  // "20" alone could be anything.
  if (!half && !/[:h]/i.test(text)) return null;
  if (half) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (half === "p" ? 12 : 0);
  }
  if (hour > 23 || minute > 59 || second > 59) return null;
  return hour * HOUR + minute * MINUTE + second * SECOND;
}

/**
 * Read "20:30", "20h30", "8:30 pm", "2027-01-31" or "2027-01-31 20:30".
 * Nothing when it is none of them: a day and a month the other way round
 * would be another date, so only the order above is taken.
 */
export function readUntil(text: string): Until | null {
  const words = text.trim();
  const date = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[\sT]+(.+))?$/i.exec(words);
  if (!date) {
    const time = timeOfDay(words);
    return time === null ? null : { kind: "day", time };
  }
  const [year, month, day] = [Number(date[1]), Number(date[2]), Number(date[3])];
  const start = Date.UTC(year, month - 1, day);
  const made = new Date(start);
  // The 31st of April is no date.
  if (year < 1970 || made.getUTCMonth() !== month - 1 || made.getUTCDate() !== day) return null;
  const time = date[4] === undefined ? 0 : timeOfDay(date[4]);
  return time === null ? null : { kind: "date", local: start + time };
}

/** `moment` as the clock on the wall shows it, as if that were UTC. */
export function toLocal(moment: number, offsetAt: OffsetAt): number {
  return moment + offsetAt(moment) * MINUTE;
}

/**
 * The moment the clock on the wall shows `local`. When clocks go back it shows
 * it twice: the first one. When they go forward it may skip it: the same time
 * after what was there before, so 02:30 is 03:30.
 */
export function toMoment(local: number, offsetAt: OffsetAt): number {
  const before = offsetAt(local - DAY) * MINUTE;
  const after = offsetAt(local + DAY) * MINUTE;
  const first = local - before;
  if (before === after || offsetAt(first) * MINUTE === before) return first;
  const second = local - after;
  return offsetAt(second) * MINUTE === after ? second : first;
}

/** How long a time of day stays reached before the next day's is counted. */
export const STAYS = HOUR;

/**
 * The moment to count down to. A time of day is that of today or of tomorrow;
 * once reached it stays so for an hour.
 */
export function targetOf(until: Until, now: number, offsetAt: OffsetAt): number {
  if (until.kind === "date") return toMoment(until.local, offsetAt);
  const local = toLocal(now, offsetAt);
  const today = local - (((local % DAY) + DAY) % DAY);
  let target = 0;
  for (const day of [today - DAY, today, today + DAY]) {
    target = toMoment(day + until.time, offsetAt);
    if (now - target < STAYS) break;
  }
  return target;
}

/** The whole seconds left: 5 minutes start as 5:00, and end as 0:00 is reached. */
export function secondsLeft(ms: number): number {
  return Math.max(0, Math.ceil(ms / SECOND));
}

const two = (number: number): string => String(number).padStart(2, "0");

/**
 * A time in cells: one for each figure, and one for the letter of the days.
 * "05:00", "1:05:00" or "2", "d", "01:05:00".
 */
export function cellsOf(seconds: number, dayLetter: string): string[] {
  const whole = Math.max(0, Math.floor(seconds));
  const days = Math.floor(whole / 86_400);
  const hours = Math.floor(whole / 3600) % 24;
  const rest = `${two(Math.floor(whole / 60) % 60)}:${two(whole % 60)}`;
  if (days > 0) return [...String(days), ` ${dayLetter} `, ...`${two(hours)}:${rest}`];
  return hours > 0 ? [...`${hours}:${rest}`] : [...rest];
}

/** The time of day in cells: `parts` is 3 with the seconds, 2 without. */
export function clockCells(local: number, half: boolean, parts: 2 | 3): string[] {
  const second = Math.floor((((local % DAY) + DAY) % DAY) / SECOND);
  const hour = Math.floor(second / 3600);
  const minute = two(Math.floor(second / 60) % 60);
  const end = parts === 3 ? `:${two(second % 60)}` : "";
  if (!half) return [...`${two(hour)}:${minute}${end}`];
  return [...`${hour % 12 || 12}:${minute}${end}`, hour < 12 ? " AM" : " PM"];
}
