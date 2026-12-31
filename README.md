# OR Countdown

An [OpenRecord](https://openrecord.studio) plugin that shows a countdown, a
stopwatch or a clock, as a source of your scene.

![Four countdowns drawn by the plugin](listing/banner.png)

- A countdown of a duration, to a time of day or to a date.
- A stopwatch, or the local time in 24 or 12 hours.
- Ready words in English and French: starting soon, be right back, ending. Or yours.
- A message at the end, and a bar or a ring for the time left.
- Three timers, each with shortcuts to start, pause, reset and add a minute. They are
  kept when OpenRecord closes.
- Four fonts, four styles, three sizes, your colors.

User guide: [English](docs/guide.md), [français](docs/guide.fr.md).

## Install

You need a version of OpenRecord with host API 0.1.4. Once the plugin is published:

```sh
or plugin add https://github.com/BuuDevOff/openrecord-countdown
```

The plugin is then in the Marketplace of OpenRecord. Install it, turn it on, then in
Production choose **Add source > Plugin** and pick it in the menu of the source.

It asks for three permissions: to draw a source, to offer shortcuts, and to keep the
timers (64 KiB at most). It runs in a sandbox: no network, no file of yours.

## Limits

- **Letters**: Latin ones, with the accents of the languages of Europe. A letter of
  another alphabet or an emoji leaves a space.
- **Daylight saving on Windows**: the script engine knows the offset of today and not
  that of another date. A countdown to a date after the clocks change is one hour off
  until they do, then right. On Linux and macOS it is right from the start.
- **A stopwatch has no end**: one that runs as OpenRecord closes goes on, and shows a
  day the next day. Reset it with its shortcut.
- **A picture a second**: the bar and the ring move with the figures.
- Three timers and 16 settings. The time zone is that of the computer.
- The message has letters of 90 pixels at most, smaller ones when it is long. A title
  or a message that is still too wide ends with "…".
- No sound at the end.
- **Not tried yet**: Linux and macOS, the workflows of this repository, and a shortcut
  pressed in OpenRecord itself. The tests run the plugin in OpenRecord's script engine
  with a stand-in for the rest.
- The package is 18 MB: the letters in each font, style and size.

## How it is made

The plugin is a script in TypeScript, a language whose engine in OpenRecord is slow
at loops over pixels. So the letters are drawn beforehand in each font, style and
size, by [`tools/atlas.py`](tools/atlas.py). The plugin colors those it needs once,
then copies the figures that changed into the picture it keeps. When the second did
not change it answers that nothing did.

| File | What it does |
|---|---|
| [`main.ts`](main.ts) | what OpenRecord calls: `draw`, the actions |
| [`src/adapter.ts`](src/adapter.ts) | the settings and actions of host API 0.1.4, in one place |
| [`src/settings.ts`](src/settings.ts) | what the user can set on each source |
| [`src/time.ts`](src/time.ts) | dates, time zones and how a time is written |
| [`src/timers.ts`](src/timers.ts) | the three timers, and what is kept of them |
| [`src/view.ts`](src/view.ts) | what a source shows at a moment |
| [`src/look.ts`](src/look.ts), [`src/shapes.ts`](src/shapes.ts), [`src/letters.ts`](src/letters.ts) | the picture |
| [`assets`](assets) | the letters, made by `tools/atlas.py` |

Time of the plugin's own work in OpenRecord's script engine, on a Ryzen 7 7800X3D
that was also compiling, without the way of the picture to OpenRecord. Each number is
one run of `tools/bench.mjs`; "a second" is the average of 600 seconds.

| Look | Picture | The first picture | The other figures, once | A new second | Nothing new | The message, once |
|---|---|---|---|---|---|---|
| Medium, bar | 730 x 373 | 58 ms | 13 ms | 0.21 ms | 0.021 ms | 28 ms |
| Large, bar, glow | 1177 x 588 | 87 ms | 80 ms | 0.37 ms | 0.026 ms | 37 ms |
| Small, ring | 404 x 404 | 39 ms | 5 ms | 0.10 ms | 0.026 ms | 4 ms |
| Medium, ring | 800 x 800 | 56 ms | 18 ms | 0.23 ms | 0.022 ms | 23 ms |
| Large, ring, glow | 1288 x 1288 | 150 ms | 73 ms | 0.42 ms | 0.029 ms | 35 ms |
| Large, bar, glow, 60 letters in the title and the message | 1764 x 513 | 110 ms | 96 ms | 0.49 ms | 0.019 ms | 50 ms |
| Large, ring, glow, 60 letters in both | 1264 x 1264 | 173 ms | 89 ms | 0.39 ms | 0.016 ms | 21 ms |

The other figures are made ready one at a time, while nothing changes. A new second
sends the whole picture to OpenRecord: 6.6 MB for the
largest look here. A source keeps 1 to 10 MB, and the plugin may have 256 MB.

To work on it you need [Node](https://nodejs.org) 22.18 or later and the `or` program
of OpenRecord. Nothing is installed from npm, and neither is needed to use the plugin.

```sh
npm test                               # the time and the timers
OR=or npm run test:engine              # the packed plugin in OpenRecord's script engine
OR=or node tools/bench.mjs             # the table above
OR=or node tools/pictures.mjs && python tools/pictures.py    # the pictures of the listing
python tools/atlas.py                  # the letters (Pillow, numpy and fontTools)
or plugin pack . --key publisher.seed
```

## Licence

The code is under the [MIT licence](LICENSE). The letters were drawn from fonts under
the SIL Open Font License 1.1, whose texts are in the package too:

| Font | Used for | Licence |
|---|---|---|
| [Inter](https://github.com/rsms/inter) | bold, light | [Inter-OFL.txt](assets/licenses/Inter-OFL.txt) |
| [Saira Condensed](https://github.com/Omnibus-Type/Saira) | condensed | [SairaCondensed-OFL.txt](assets/licenses/SairaCondensed-OFL.txt) |
| [Recursive](https://github.com/arrowtype/recursive) | casual | [Recursive-OFL.txt](assets/licenses/Recursive-OFL.txt) |

The font file of Recursive came without its licence: the text is that of the OFL 1.1,
with the copyright line the font names.
