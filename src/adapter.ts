// How a script offers what host API 0.1.4 brought: numbers, colors, texts and
// actions. If the names of `openrecord.d.ts` change, this file alone does.
import type { Host, Label, OfferedAction, OnlyWhen, Plugin, Setting } from "openrecord";

export type { OfferedAction };

/** A setting may be shown only while the one of an earlier key has a value. */
const rule = (when?: OnlyWhen) => (when ? { onlyWhen: when } : {});

type Range = [min: number, max: number, step: number, first: number];

export const number = (key: string, label: Label, [min, max, step, first]: Range, when?: OnlyWhen): Setting => ({
  type: "number",
  key,
  label,
  min,
  max,
  step,
  default: first,
  ...rule(when),
});

/** A color is "#rrggbbaa". */
export const color = (key: string, label: Label, first: string, when?: OnlyWhen): Setting => ({
  type: "color",
  key,
  label,
  default: first,
  ...rule(when),
});

export const text = (key: string, label: Label, first: string, maxChars: number, when?: OnlyWhen): Setting => ({
  type: "text",
  key,
  label,
  default: first,
  maxChars,
  ...rule(when),
});

/**
 * The part of a plugin that offers `actions` and does the one asked for. Two
 * forms of the offer were drawn up for host API 0.1.4, a list of the plugin and
 * a call: both are given until one is released. The same offer twice is one.
 */
export const withActions = (actions: OfferedAction[], run: (host: Host, id: string) => void): Plugin & { actions: OfferedAction[] } => ({
  actions,
  start(host) {
    if (typeof host.offerActions === "function") host.offerActions(actions);
  },
  action: (host, id) => run(host, id),
});
