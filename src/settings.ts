// What the user can set on each source, 16 settings at most, and how the texts
// the plugin is given back are read.
import type { Label, Setting } from "openrecord";
import { color, number, text } from "./adapter.ts";
import { readColor, type Color } from "./colors.ts";
import type { Look, Progress, Size, Style } from "./look.ts";
import { MINUTE, SECOND } from "./time.ts";
import type { Start } from "./timers.ts";

/** What the words of a source are for: ready ones, in two languages, or the user's. */
interface Preset {
  value: string;
  label: Label;
  title: string;
  message: string;
  /** The letter of the days. */
  day: string;
}

const OWN = "own";
const PRESETS: Preset[] = [
  { value: "starting", label: "Starting soon", title: "Starting soon", message: "Here we go!", day: "d" },
  { value: "break", label: "Be right back", title: "Be right back", message: "Back any moment", day: "d" },
  { value: "ending", label: "Ending", title: "Ending soon", message: "Thanks for watching!", day: "d" },
  { value: "starting-fr", label: "Ça commence bientôt", title: "Ça commence bientôt", message: "C’est parti !", day: "j" },
  { value: "break-fr", label: "De retour bientôt", title: "De retour bientôt", message: "On revient tout de suite", day: "j" },
  { value: "ending-fr", label: "Bientôt la fin", title: "Bientôt la fin", message: "Merci d’avoir regardé !", day: "j" },
];

export type Mode = "duration" | "until" | "stopwatch" | "clock" | "clock-short" | "clock-12";

export const TIMERS = ["1", "2", "3"] as const;

const choice = (key: string, label: Label, first: string, options: [value: string, label: Label][]): Setting => ({
  type: "choice",
  key,
  label,
  options: options.map(([value, name]) => ({ value, label: name })),
  default: first,
});

const COLOR: Color = [255, 255, 255, 1];
const ACCENT: Color = [139, 92, 246, 1];
const BACK: Color = [12, 10, 20, 0.8];

export const settings: Setting[] = [
  choice("mode", { en: "Shows", fr: "Affiche" }, "duration", [
    ["duration", { en: "Countdown of a duration", fr: "Compte à rebours d’une durée" }],
    ["until", { en: "Countdown to a time or a date", fr: "Compte à rebours jusqu’à une heure ou une date" }],
    ["stopwatch", { en: "Stopwatch", fr: "Chronomètre" }],
    ["clock", { en: "Clock, 20:30:15", fr: "Horloge, 20:30:15" }],
    ["clock-short", { en: "Clock, 20:30", fr: "Horloge, 20:30" }],
    ["clock-12", { en: "Clock, 8:30 PM", fr: "Horloge, 8:30 PM" }],
  ]),
  number("minutes", { en: "Minutes", fr: "Minutes" }, [0, 720, 1, 5], ["mode", "duration"]),
  number("seconds", { en: "Seconds", fr: "Secondes" }, [0, 59, 1, 0], ["mode", "duration"]),
  text("until", { en: "Until (20:30 or 2027-01-31 20:30)", fr: "Jusqu’à (20:30 ou 2027-01-31 20:30)" }, "20:00", 32, [
    "mode",
    "until",
  ]),
  choice("words", { en: "Words", fr: "Textes" }, "starting", [
    ...PRESETS.map(({ value, label }): [string, Label] => [value, label]),
    [OWN, { en: "Mine", fr: "Les miens" }],
  ]),
  text("title", { en: "Title", fr: "Titre" }, "", 60, ["words", OWN]),
  text("message", { en: "Message at the end", fr: "Message de fin" }, "", 60, ["words", OWN]),
  choice("timer", { en: "Timer (each has its shortcuts)", fr: "Minuteur (chacun a ses raccourcis)" }, "1", [
    ["1", { en: "Timer 1", fr: "Minuteur 1" }],
    ["2", { en: "Timer 2", fr: "Minuteur 2" }],
    ["3", { en: "Timer 3", fr: "Minuteur 3" }],
  ]),
  choice("start", { en: "Starts", fr: "Démarre" }, "shown", [
    ["shown", { en: "Each time it comes on screen", fr: "À chaque apparition à l’écran" }],
    ["once", { en: "The first time it is on screen", fr: "À la première apparition à l’écran" }],
    ["manual", { en: "With its shortcut", fr: "Avec son raccourci" }],
  ]),
  choice("size", { en: "Size", fr: "Taille" }, "medium", [
    ["small", { en: "Small", fr: "Petite" }],
    ["medium", { en: "Medium", fr: "Moyenne" }],
    ["large", { en: "Large", fr: "Grande" }],
  ]),
  choice("font", { en: "Font", fr: "Police" }, "strong", [
    ["strong", { en: "Bold", fr: "Grasse" }],
    ["light", { en: "Light", fr: "Fine" }],
    ["condensed", { en: "Condensed", fr: "Étroite" }],
    ["casual", { en: "Casual", fr: "Décontractée" }],
  ]),
  choice("style", { en: "Style", fr: "Style" }, "plain", [
    ["plain", { en: "Plain", fr: "Simple" }],
    ["shadow", { en: "Shadow", fr: "Ombre" }],
    ["outline", { en: "Outline", fr: "Contour" }],
    ["glow", { en: "Glow", fr: "Lueur" }],
  ]),
  choice("progress", { en: "Progress", fr: "Progression" }, "bar", [
    ["bar", { en: "Bar", fr: "Barre" }],
    ["ring", { en: "Ring", fr: "Anneau" }],
    ["none", { en: "None", fr: "Aucune" }],
  ]),
  color("color", { en: "Text color", fr: "Couleur du texte" }, "#ffffffff"),
  color("accent", { en: "Color of the progress and of the effect", fr: "Couleur de la progression et de l’effet" }, "#8b5cf6ff"),
  color("back", { en: "Background (transparent for none)", fr: "Fond (transparent pour aucun)" }, "#0c0a14cc"),
];

export interface Wanted {
  mode: Mode;
  /** In milliseconds. */
  duration: number;
  until: string;
  title: string;
  message: string;
  day: string;
  timer: string;
  start: Start;
  look: Look;
}

type Given = Record<string, string | undefined>;

/** The value of a choice, or its first one: an older version may have had others. */
function chosen<T extends string>(given: Given, key: string): T {
  const setting = settings.find((one) => one.key === key) as unknown as { options: { value: string }[]; default: string };
  const value = given[key];
  return (setting.options.some((option) => option.value === value) ? value : setting.default) as T;
}

function whole(value: string | undefined, most: number, otherwise: number): number {
  const read = Number(value === undefined || value.trim() === "" ? Number.NaN : value);
  return Number.isFinite(read) ? Math.max(0, Math.min(most, Math.round(read))) : otherwise;
}

/** Whatever the texts are, something can be drawn. */
export function read(given: Given): Wanted {
  const mode = chosen<Mode>(given, "mode");
  const preset = PRESETS.find(({ value }) => value === chosen(given, "words"));
  const counts = mode === "duration" || mode === "until";
  // The ready words are about something to come: a clock has only the user's.
  const words = preset && !counts ? { title: "", message: "" } : (preset ?? { title: given["title"] ?? "", message: given["message"] ?? "" });
  return {
    mode,
    duration: whole(given["minutes"], 720, 5) * MINUTE + whole(given["seconds"], 59, 0) * SECOND,
    until: given["until"] ?? "20:00",
    title: words.title,
    message: counts ? words.message : "",
    day: preset?.day ?? "d",
    timer: chosen(given, "timer"),
    start: chosen<Start>(given, "start"),
    look: {
      font: chosen(given, "font"),
      style: chosen<Style>(given, "style"),
      size: chosen<Size>(given, "size"),
      progress: chosen<Progress>(given, "progress"),
      color: readColor(given["color"], COLOR),
      accent: readColor(given["accent"], ACCENT),
      back: readColor(given["back"], BACK),
    },
  };
}
