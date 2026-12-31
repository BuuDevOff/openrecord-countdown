import assert from "node:assert/strict";
import { test } from "node:test";
import { cellsOf, clockCells, HOUR, MINUTE, readUntil, secondsLeft, targetOf, toLocal, toMoment, type OffsetAt } from "../src/time.ts";

/** The offsets of a real time zone, which Node knows. */
function zone(timeZone: string): OffsetAt {
  const format = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" });
  return (moment) => {
    const name = format.formatToParts(moment).find(({ type }) => type === "timeZoneName")!.value;
    const [, sign, hours, minutes] = /^GMT(?:([+-])(\d\d):(\d\d))?$/.exec(name)!;
    return sign ? (sign === "-" ? -1 : 1) * (Number(hours) * 60 + Number(minutes)) : 0;
  };
}

const paris = zone("Europe/Paris");
const utc = (text: string) => Date.parse(`${text}Z`);
const until = (text: string, now: string, offsetAt: OffsetAt) =>
  new Date(targetOf(readUntil(text)!, utc(now), offsetAt)).toISOString().slice(0, 19);

test("a time or a date is read, and nothing else", () => {
  const time = (hour: number, minute = 0, second = 0) => ({ kind: "day", time: ((hour * 60 + minute) * 60 + second) * 1000 });
  for (const [text, wanted] of [
    ["20:30", time(20, 30)],
    [" 20:30:15 ", time(20, 30, 15)],
    ["20h30", time(20, 30)],
    ["20h", time(20)],
    ["8:30 pm", time(20, 30)],
    ["8 PM", time(20)],
    ["12:00 am", time(0)],
    ["12:30 p.m.", time(12, 30)],
    ["2027-01-31 20:30", { kind: "date", local: utc("2027-01-31T20:30:00") }],
    ["2027-1-5T8:00", { kind: "date", local: utc("2027-01-05T08:00:00") }],
    ["2028-02-29", { kind: "date", local: utc("2028-02-29T00:00:00") }],
  ] as const) {
    assert.deepEqual(readUntil(text), wanted, text);
  }
  for (const text of ["", "soon", "20", "24:00", "12:60", "13:00 pm", "0:30 am", "31/01/2027", "2027-02-29", "2027-04-31", "2027-13-01", "2027-01-31 25:00", "20:30 tomorrow", "\u0000"]) {
    assert.equal(readUntil(text), null, text);
  }
});

test("a time of day is that of today, then of tomorrow", () => {
  // It is 13:00 in Paris.
  assert.equal(until("20:30", "2027-01-10T12:00:00", paris), "2027-01-10T19:30:00");
  assert.equal(until("11:00", "2027-01-10T12:00:00", paris), "2027-01-11T10:00:00");
  // The same moment, another day in Auckland.
  assert.equal(until("8:00", "2027-01-10T12:00:00", zone("Pacific/Auckland")), "2027-01-10T19:00:00");
  // Half an hour and a quarter are offsets too.
  assert.equal(until("20:30", "2027-01-10T12:00:00", zone("Asia/Kathmandu")), "2027-01-10T14:45:00");
  assert.equal(until("20:30", "2027-01-10T12:00:00", zone("America/St_Johns")), "2027-01-11T00:00:00");
});

test("a time that was reached stays so for an hour, over midnight too", () => {
  assert.equal(until("20:30", "2027-01-10T20:29:59", paris), "2027-01-10T19:30:00");
  assert.equal(until("20:30", "2027-01-10T20:30:00", paris), "2027-01-11T19:30:00");
  // 00:10 in Paris: 23:45 was yesterday, and midnight today.
  assert.equal(until("23:45", "2027-01-10T23:10:00", paris), "2027-01-10T22:45:00");
  assert.equal(until("0:00", "2027-01-10T23:10:00", paris), "2027-01-10T23:00:00");
  assert.equal(until("0:00", "2027-01-10T22:59:59", paris), "2027-01-10T23:00:00");
  // The first second of a year, from the one before.
  assert.equal(until("0:00", "2026-12-31T22:00:00", paris), "2026-12-31T23:00:00");
});

test("daylight saving changes how far a time is, not what the clock shows", () => {
  // On 2027-03-28 Paris goes from 02:00 to 03:00, on 2027-10-31 from 03:00 to 02:00.
  assert.equal(until("8:00", "2027-03-27T22:00:00", paris), "2027-03-28T06:00:00");
  assert.equal(until("8:00", "2027-10-30T21:00:00", paris), "2027-10-31T07:00:00");
  assert.equal(until("2027-07-14 21:00", "2027-01-10T12:00:00", paris), "2027-07-14T19:00:00");
  // 02:30 does not exist that night, and is there twice in the other one.
  assert.equal(until("2027-03-28 2:30", "2027-01-10T12:00:00", paris), "2027-03-28T01:30:00");
  assert.equal(until("2027-10-31 2:30", "2027-01-10T12:00:00", paris), "2027-10-31T00:30:00");
  const newYork = zone("America/New_York");
  assert.equal(until("2027-03-14 3:00", "2027-01-10T12:00:00", newYork), "2027-03-14T07:00:00");
  // Half an hour of daylight saving.
  const lordHowe = zone("Australia/Lord_Howe");
  assert.equal(until("2027-07-01 12:00", "2027-01-10T12:00:00", lordHowe), "2027-07-01T01:30:00");
});

test("every hour of a year comes back from what the clock shows", () => {
  for (const name of ["Europe/Paris", "America/New_York", "Australia/Lord_Howe", "Asia/Kolkata", "UTC"]) {
    const offsetAt = zone(name);
    for (let moment = utc("2027-01-01T00:00:00"); moment < utc("2028-01-01T00:00:00"); moment += HOUR) {
      const local = toLocal(moment, offsetAt);
      const back = toMoment(local, offsetAt);
      // An hour the clock shows twice is the first one.
      assert.ok(back === moment || (back < moment && toLocal(back, offsetAt) === local), `${name} ${moment}`);
    }
  }
});

test("a date that is past stays past", () => {
  assert.equal(until("2020-01-01 10:00", "2027-01-10T12:00:00", paris), "2020-01-01T09:00:00");
  assert.equal(secondsLeft(-5), 0);
});

test("the figures end at zero as the time does", () => {
  assert.equal(secondsLeft(5 * MINUTE), 300);
  assert.equal(secondsLeft(5 * MINUTE - 1), 300);
  assert.equal(secondsLeft(1), 1);
  assert.equal(secondsLeft(0), 0);
  const written = (seconds: number) => cellsOf(seconds, "d").join("");
  assert.equal(written(0), "00:00");
  assert.equal(written(3599), "59:59");
  assert.equal(written(3600), "1:00:00");
  assert.equal(written(86_399), "23:59:59");
  assert.equal(written(86_400 * 12 + 61), "12 d 00:01:01");
  assert.equal(written(-3), "00:00");
});

test("a clock shows the hour in 24 or in 12", () => {
  const at = (hour: number, minute: number) => (hour * 60 + minute) * MINUTE;
  assert.equal(clockCells(at(0, 5), false, 3).join(""), "00:05:00");
  assert.equal(clockCells(at(0, 5), true, 2).join(""), "12:05 AM");
  assert.equal(clockCells(at(12, 0), true, 2).join(""), "12:00 PM");
  assert.equal(clockCells(at(23, 59), true, 2).join(""), "11:59 PM");
  // Before 1970, as a computer whose clock is wrong.
  assert.equal(clockCells(-MINUTE, false, 2).join(""), "23:59");
});
