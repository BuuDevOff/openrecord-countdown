# OR Countdown: user guide

[En français](guide.fr.md)

## Add it to a scene

Install the plugin and turn it on in **Settings > Plugins**. In Production choose
**Add source > Plugin** and pick **OR Countdown**. The settings of the source are
those below. Add the source again for another countdown: each has its own
settings.

## What it shows

| Shows | What it does |
|---|---|
| Countdown of a duration | from the minutes and seconds you set, down to 0 |
| Countdown to a time or a date | to `20:30`, `20h30`, `8:30 pm`, `2027-01-31` or `2027-01-31 20:30` |
| Stopwatch | counts up from 0 |
| Clock | the time of this computer, in 24 or 12 hours |

**A time of day** is the next one: today, or tomorrow when it is past. Once it is
reached, the message stays for one hour, then the countdown to the next day
begins. So at 20:35, `20:30` shows the message and not 23 hours.

**A date** is written year, month, day. One that is past shows the message. A text
that is neither a time nor a date shows `--:--`.

A day or more is written `2 d 03:15:00`.

## Words

**Starting soon**, **Be right back** and **Ending**, in English and in French, give
a title and a message for the end. Choose **Mine** to write both. Leave the title
empty to have none; leave the message empty to stay on `00:00`.

A stopwatch and a clock show a title only when the words are yours.

## Timers and shortcuts

There are three timers. A source follows the one you choose: use the same one in
two scenes to have the same time in both, and another one for a countdown apart.

Each timer has three actions, to which you can give a shortcut:

- **start or pause**; a countdown that is over starts again;
- **reset**: back to the start. A timer that ran goes on from there;
- **one more minute**; a countdown that is over gets one minute.

They do nothing to a clock or to a countdown to a time.

**Starts** says when a timer begins:

- **Each time it comes on screen**: from the start whenever the source was off the
  screen for more than 3 seconds. The one for "be right back".
- **The first time it is on screen**: it then goes on, seen or not, until you reset
  it.
- **With its shortcut**: it waits for you, also after a reset.

A timer is kept when OpenRecord closes. One that was paused is still paused. One
that ran has gone on meanwhile; if it is over, it starts again the next time it is
shown, unless it starts with a shortcut or only once. A stopwatch is never over:
pause it or reset it.

## Look

- **Size**: figures of 72, 144 or 216 pixels. Choose the one nearest to what you
  need, then resize the source in the scene.
- **Font**: bold, light, condensed or casual.
- **Style**: plain, or with a shadow, an outline or a glow. The outline and the
  glow have the color of the progress.
- **Progress**: a bar or a ring for the time that is left. For a stopwatch and a
  clock it fills once a minute.
- **Background**: any color; make it transparent to have none.
